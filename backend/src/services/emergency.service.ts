import type { EmergencyStatus, EmergencyTrigger, Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { decrypt, decryptOpt, encrypt, encryptOpt, randomToken, sha256 } from '../utils/crypto.js';
import { parseCoords } from '../utils/geo.js';
import { notifyContacts, recomputeEventStatus, TERMINAL, notificationProviders } from './notification.service.js';
import { alertText, cancelText, resolveText } from './alertMessages.js';
import { recordConsent } from './consent.service.js';
import { audit } from './audit.service.js';
import { emitToAdmins, emitToUser } from '../realtime/socket.js';
import { closeAssignmentsForEvent, offerToResponders, survivorAssignmentView } from './responder.service.js';

export interface LocationInput {
  lat?: number;
  lng?: number;
  /** Area the survivor typed or picked instead of (or in addition to) GPS. */
  areaLabel?: string;
  accuracyM?: number;
  source?: 'GPS' | 'NETWORK' | 'MANUAL' | 'TELECOM';
  capturedAt?: string;
}

export interface ActivateInput {
  trigger: EmergencyTrigger;
  shareLocation: boolean;
  location?: LocationInput;
  /** Ask nearby VERIFIED responders too (only honoured if enabled in settings). */
  requestResponders?: boolean;
}

const ACTIVE: EmergencyStatus[] = ['ACTIVATED', 'PROCESSING', 'NOTIFICATION_SENT', 'DELIVERED', 'FAILED'];

/** Background dispatch promises – lets tests and graceful shutdown await completion. */
export const pendingDispatches = new Set<Promise<unknown>>();
const track = (p: Promise<unknown>) => {
  pendingDispatches.add(p);
  p.finally(() => pendingDispatches.delete(p));
};

async function setStatus(eventId: string, userId: string, status: EmergencyStatus) {
  await prisma.emergencyEvent.update({ where: { id: eventId }, data: { status } });
  emitToUser(userId, 'emergency:update', { id: eventId, status });
  emitToAdmins('emergency:update', { id: eventId, status });
}

function alias(user: { displayName: string; deviceSettings: { shareNameInAlerts: boolean } | null }) {
  return user.deviceSettings?.shareNameInAlerts === false ? null : user.displayName;
}

type Tx = Prisma.TransactionClient;

async function addLocationInternal(db: Tx | typeof prisma, eventId: string, loc: LocationInput) {
  const hasCoords = typeof loc.lat === 'number' && typeof loc.lng === 'number';
  if (!hasCoords && !loc.areaLabel?.trim()) return null;
  const source = loc.source ?? (hasCoords ? 'GPS' : 'MANUAL');
  return db.locationUpdate.create({
    data: {
      eventId,
      coordsEnc: hasCoords ? encrypt(`${loc.lat!.toFixed(6)},${loc.lng!.toFixed(6)}`) : null,
      areaLabelEnc: encryptOpt(loc.areaLabel?.trim() || null),
      accuracyM: loc.accuracyM ?? null,
      source,
      // Only a device GPS fix is treated as precise. Network/telecom/manual are approximate.
      isApproximate: source !== 'GPS' || (loc.accuracyM ?? 0) > 100,
      capturedAt: loc.capturedAt ? new Date(loc.capturedAt) : new Date(),
    },
  });
}

/**
 * SOS workflow.
 * The user row is locked (SELECT … FOR UPDATE) for the duration of the check-and-create, so
 * concurrent presses (double taps, phone + USSD at once) serialise and produce ONE event.
 * Event, location and consent are written in one transaction. Notifications are dispatched
 * afterwards and their real results drive the status. Police/organisations are never contacted.
 */
export async function activate(userId: string, input: ActivateInput) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${userId} FOR UPDATE`;
    const existing = await tx.emergencyEvent.findFirst({
      where: { userId, status: { in: ACTIVE }, activatedAt: { gt: new Date(Date.now() - 30 * 60_000) } },
      orderBy: { activatedAt: 'desc' },
    });
    if (existing && existing.status !== 'FAILED') return { eventId: existing.id, duplicate: true as const };

    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, include: { deviceSettings: true } });
    const locationContacts = await tx.emergencyContact.count({ where: { userId, isActive: true, canReceiveLocation: true } });
    const settings = user.deviceSettings;
    const responderAssist = !!input.requestResponders && !!settings?.responderAssistEnabled;
    // Location may be stored when the survivor shares it with contacts OR with an assigned responder.
    const shareLocation =
      input.shareLocation && settings?.locationSharingMode !== 'NEVER' && (locationContacts > 0 || responderAssist);

    const rawToken = shareLocation && locationContacts > 0 ? randomToken(24) : undefined;
    const event = await tx.emergencyEvent.create({
      data: {
        userId,
        trigger: input.trigger,
        status: 'ACTIVATED',
        locationShared: shareLocation,
        responderAssist,
        isSimulated: notificationProviders().SMS.simulated,
        ...(rawToken
          ? { shareTokenHash: sha256(rawToken), shareExpiresAt: new Date(Date.now() + env.LOCATION_LINK_TTL_HOURS * 3600_000) }
          : {}),
      },
    });
    if (shareLocation) {
      await recordConsent(userId, 'LOCATION_SHARING', true, { tx, subjectId: event.id, details: { scope: 'emergency_event' } });
      if (input.location) await addLocationInternal(tx, event.id, input.location);
    }
    if (responderAssist) {
      await recordConsent(userId, 'RESPONDER_ASSIST', true, { tx, subjectId: event.id, details: { scope: 'emergency_event' } });
    }
    return { eventId: event.id, duplicate: false as const, rawToken, user };
  });

  if (result.duplicate) return { event: await getEvent(userId, result.eventId), duplicate: true };

  const { eventId, rawToken, user } = result;
  // Audit without identifying the survivor (admins see pseudonyms only).
  await audit({ actorId: null, action: 'emergency.activate', targetType: 'emergency_event', targetId: eventId, metadata: { trigger: input.trigger } });
  emitToAdmins('emergency:new', { id: eventId, trigger: input.trigger });
  await setStatus(eventId, userId, 'PROCESSING');

  const link = rawToken ? `${env.PUBLIC_APP_URL}/track/${rawToken}` : undefined;
  const who = alias(user);
  const lang = user.preferredLanguage;
  track(
    notifyContacts(eventId, userId, (c) => alertText(lang, who, c.canReceiveLocation ? link : undefined), 'ALERT')
      .then(() => recomputeEventStatus(eventId))
      .catch(async (e) => {
        console.error('[sos] dispatch error', e?.message);
        await recomputeEventStatus(eventId);
      }),
  );
  const ev = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: eventId } });
  if (ev.responderAssist) track(offerToResponders(eventId).catch((e) => console.error('[sos] responder offer error', e?.message)));

  return { event: await getEvent(userId, eventId), duplicate: false, trackingLinkIssued: !!link };
}

async function ownedEvent(userId: string, id: string) {
  const e = await prisma.emergencyEvent.findFirst({ where: { id, userId } });
  if (!e) throw ApiError.notFound('Emergency event not found');
  return e;
}

export async function addLocation(userId: string, id: string, loc: LocationInput) {
  const e = await ownedEvent(userId, id);
  if (TERMINAL.includes(e.status)) throw ApiError.badRequest('This alert is no longer active');
  if (!e.locationShared) throw ApiError.forbidden('Location sharing is off for this alert');
  if (!(await addLocationInternal(prisma, id, loc))) throw ApiError.badRequest('Provide coordinates or an area');
  return { ok: true };
}

export async function stopLocationSharing(userId: string, id: string) {
  await ownedEvent(userId, id);
  await prisma.emergencyEvent.update({ where: { id }, data: { shareTokenHash: null, shareExpiresAt: null, locationShared: false } });
  await recordConsent(userId, 'LOCATION_SHARING', false, { subjectId: id });
  await audit({ actorId: null, action: 'emergency.location_stop', targetType: 'emergency_event', targetId: id });
  return getEvent(userId, id);
}

async function close(userId: string, id: string, status: 'CANCELLED' | 'RESOLVED') {
  const e = await ownedEvent(userId, id);
  if (TERMINAL.includes(e.status)) return getEvent(userId, id);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { deviceSettings: true } });
  await prisma.$transaction(async (tx) => {
    await tx.emergencyEvent.update({
      where: { id },
      data: {
        status,
        shareTokenHash: null,
        shareExpiresAt: null,
        ...(status === 'CANCELLED' ? { cancelledAt: new Date() } : { resolvedAt: new Date() }),
      },
    });
    await closeAssignmentsForEvent(tx, id, status);
  });
  await audit({ actorId: null, action: status === 'CANCELLED' ? 'emergency.cancel' : 'emergency.resolve', targetType: 'emergency_event', targetId: id });
  emitToUser(userId, 'emergency:update', { id, status });
  emitToAdmins('emergency:update', { id, status });
  const reached = await prisma.notificationAttempt.findMany({
    where: { eventId: id, purpose: 'ALERT', status: { not: 'FAILED' }, contactId: { not: null } },
    select: { contactId: true },
    distinct: ['contactId'],
  });
  const ids = reached.map((r) => r.contactId!);
  if (ids.length) {
    const who = alias(user);
    const text = status === 'CANCELLED' ? cancelText(user.preferredLanguage, who) : resolveText(user.preferredLanguage, who);
    track(notifyContacts(id, userId, () => text, status === 'CANCELLED' ? 'CANCEL' : 'RESOLVE', ids).catch(() => undefined));
  }
  return getEvent(userId, id);
}

export const cancel = (userId: string, id: string) => close(userId, id, 'CANCELLED');
export const resolve = (userId: string, id: string) => close(userId, id, 'RESOLVED');

function locationView(l: { coordsEnc: string | null; areaLabelEnc: string | null; accuracyM: number | null; source: string; isApproximate: boolean; capturedAt: Date }) {
  return {
    coords: decryptOpt(l.coordsEnc),
    area: decryptOpt(l.areaLabelEnc),
    accuracyM: l.accuracyM,
    source: l.source,
    isApproximate: l.isApproximate,
    capturedAt: l.capturedAt,
  };
}

export async function getEvent(userId: string, id: string) {
  const e = await prisma.emergencyEvent.findFirst({
    where: { id, userId },
    include: {
      notifications: { orderBy: { queuedAt: 'asc' }, include: { contact: true } },
      locations: { orderBy: { capturedAt: 'desc' }, take: 1 },
      audio: { where: { deletedAt: null }, select: { id: true, mimeType: true, sizeBytes: true, durationSec: true, createdAt: true, retentionUntil: true } },
      assignments: { include: { responder: { include: { user: true, organization: true } } }, orderBy: { offeredAt: 'asc' } },
    },
  });
  if (!e) throw ApiError.notFound('Emergency event not found');
  const last = e.locations[0];
  return {
    id: e.id,
    status: e.status,
    trigger: e.trigger,
    isSimulated: e.isSimulated,
    locationShared: e.locationShared,
    responderAssist: e.responderAssist,
    shareExpiresAt: e.shareExpiresAt,
    activatedAt: e.activatedAt,
    cancelledAt: e.cancelledAt,
    resolvedAt: e.resolvedAt,
    lastLocation: last ? locationView(last) : null,
    notifications: e.notifications.map((n) => ({
      id: n.id,
      contactName: n.contact ? decrypt(n.contact.nameEnc) : 'Removed contact',
      channel: n.channel,
      purpose: n.purpose,
      status: n.status,
      isSimulated: n.isSimulated,
      error: n.errorMessage,
      queuedAt: n.queuedAt,
      acceptedAt: n.acceptedAt,
      sentAt: n.sentAt,
      deliveredAt: n.deliveredAt,
      failedAt: n.failedAt,
    })),
    responders: survivorAssignmentView(e.assignments),
    audio: e.audio,
  };
}

export async function listEvents(userId: string, limit = 20) {
  const rows = await prisma.emergencyEvent.findMany({
    where: { userId },
    orderBy: { activatedAt: 'desc' },
    take: limit,
    include: { _count: { select: { notifications: true } } },
  });
  return rows.map((e) => ({
    id: e.id,
    status: e.status,
    trigger: e.trigger,
    isSimulated: e.isSimulated,
    locationShared: e.locationShared,
    activatedAt: e.activatedAt,
    cancelledAt: e.cancelledAt,
    resolvedAt: e.resolvedAt,
    notificationCount: e._count.notifications,
  }));
}

export async function getActiveEvent(userId: string) {
  const e = await prisma.emergencyEvent.findFirst({
    where: { userId, status: { in: ACTIVE }, activatedAt: { gt: new Date(Date.now() - 24 * 3600_000) } },
    orderBy: { activatedAt: 'desc' },
  });
  return e ? getEvent(userId, e.id) : null;
}

/** Public, token-based view for contacts holding a location link. Minimal data only. */
export async function trackByToken(token: string) {
  if (!token || token.length < 20) throw ApiError.notFound('This link is not valid');
  const e = await prisma.emergencyEvent.findUnique({
    where: { shareTokenHash: sha256(token) },
    include: { locations: { orderBy: { capturedAt: 'desc' }, take: 1 }, user: { include: { deviceSettings: true } } },
  });
  if (!e || !e.shareExpiresAt || e.shareExpiresAt < new Date() || TERMINAL.includes(e.status)) {
    throw ApiError.notFound('This link has expired or sharing was stopped');
  }
  const last = e.locations[0];
  const c = parseCoords(decryptOpt(last?.coordsEnc));
  return {
    name: alias(e.user),
    status: e.status,
    activatedAt: e.activatedAt,
    expiresAt: e.shareExpiresAt,
    location: last
      ? {
          lat: c?.lat ?? null,
          lng: c?.lng ?? null,
          area: decryptOpt(last.areaLabelEnc),
          accuracyM: last.accuracyM,
          isApproximate: last.isApproximate,
          capturedAt: last.capturedAt,
          source: last.source,
        }
      : null,
  };
}

/** Latest known location of an event, for an ASSIGNED responder only (checked by caller). */
export async function latestLocationForResponder(eventId: string) {
  const last = await prisma.locationUpdate.findFirst({ where: { eventId }, orderBy: { capturedAt: 'desc' } });
  return last ? locationView(last) : null;
}
