import type { EmergencyStatus, EmergencyTrigger } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { decrypt, encrypt, randomToken, sha256 } from '../utils/crypto.js';
import { notifyContacts, recomputeEventStatus, TERMINAL, notificationProviders } from './notification.service.js';
import { alertText, cancelText, resolveText } from './alertMessages.js';
import { recordConsent } from './consent.service.js';
import { emitToAdmins, emitToUser } from '../realtime/socket.js';

export interface LocationInput {
  lat: number;
  lng: number;
  accuracyM?: number;
  source?: 'GPS' | 'NETWORK' | 'MANUAL';
  capturedAt?: string;
}

export interface ActivateInput {
  trigger: EmergencyTrigger;
  shareLocation: boolean;
  location?: LocationInput;
}

const ACTIVE: EmergencyStatus[] = ['ACTIVATED', 'PROCESSING', 'NOTIFICATION_SENT', 'DELIVERED', 'FAILED'];

/** Background dispatch promises – lets tests and graceful shutdown await completion. */
export const pendingDispatches = new Set<Promise<unknown>>();

async function setStatus(eventId: string, userId: string, status: EmergencyStatus) {
  await prisma.emergencyEvent.update({ where: { id: eventId }, data: { status } });
  emitToUser(userId, 'emergency:update', { id: eventId, status });
  emitToAdmins('emergency:update', { id: eventId, status });
}

function alias(user: { displayName: string; deviceSettings: { shareNameInAlerts: boolean } | null }) {
  return user.deviceSettings?.shareNameInAlerts === false ? null : user.displayName;
}

/**
 * SOS workflow:
 * 1. Create event (ACTIVATED)  2. Store location only if the user opted to share it
 * 3. PROCESSING while notifications are attempted  4. Status derived from real attempt results.
 * Re-activating while an alert is already active returns the existing event (no duplicate alerts).
 * Never contacts police or organisations automatically.
 */
export async function activate(userId: string, input: ActivateInput) {
  const existing = await prisma.emergencyEvent.findFirst({
    where: { userId, status: { in: ACTIVE }, activatedAt: { gt: new Date(Date.now() - 30 * 60_000) } },
    orderBy: { activatedAt: 'desc' },
  });
  if (existing && existing.status !== 'FAILED') return { event: await getEvent(userId, existing.id), duplicate: true };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { deviceSettings: true } });
  const locationContacts = await prisma.emergencyContact.count({ where: { userId, isActive: true, canReceiveLocation: true } });
  const shareLocation = input.shareLocation && locationContacts > 0 && user.deviceSettings?.locationSharingMode !== 'NEVER';

  let rawToken: string | undefined;
  const event = await prisma.emergencyEvent.create({
    data: {
      userId,
      trigger: input.trigger,
      status: 'ACTIVATED',
      locationShared: shareLocation,
      isSimulated: notificationProviders().SMS.simulated,
      ...(shareLocation
        ? (() => {
            rawToken = randomToken(24);
            return {
              shareTokenHash: sha256(rawToken),
              shareExpiresAt: new Date(Date.now() + env.LOCATION_LINK_TTL_HOURS * 3600_000),
            };
          })()
        : {}),
    },
  });
  emitToAdmins('emergency:new', { id: event.id, trigger: event.trigger });

  if (shareLocation) {
    await recordConsent(userId, 'LOCATION_SHARING', true, { subjectId: event.id, details: { scope: 'emergency_event' } });
    if (input.location) await addLocationInternal(event.id, input.location);
  }

  await setStatus(event.id, userId, 'PROCESSING');
  const link = rawToken ? `${env.PUBLIC_APP_URL}/track/${rawToken}` : undefined;
  const who = alias(user);
  const lang = user.preferredLanguage;

  const job = notifyContacts(event.id, userId, (c) => alertText(lang, who, c.canReceiveLocation ? link : undefined), 'ALERT')
    .then(() => recomputeEventStatus(event.id))
    .catch(async (e) => {
      console.error('[sos] dispatch error', e?.message);
      await recomputeEventStatus(event.id);
    });
  pendingDispatches.add(job);
  job.finally(() => pendingDispatches.delete(job));

  return { event: await getEvent(userId, event.id), duplicate: false, trackingLinkIssued: !!link };
}

async function addLocationInternal(eventId: string, loc: LocationInput) {
  return prisma.locationUpdate.create({
    data: {
      eventId,
      coordsEnc: encrypt(`${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}`),
      accuracyM: loc.accuracyM ?? null,
      source: loc.source ?? 'GPS',
      capturedAt: loc.capturedAt ? new Date(loc.capturedAt) : new Date(),
    },
  });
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
  await addLocationInternal(id, loc);
  return { ok: true };
}

export async function stopLocationSharing(userId: string, id: string) {
  await ownedEvent(userId, id);
  await prisma.emergencyEvent.update({ where: { id }, data: { shareTokenHash: null, shareExpiresAt: null, locationShared: false } });
  await recordConsent(userId, 'LOCATION_SHARING', false, { subjectId: id });
  return getEvent(userId, id);
}

async function close(userId: string, id: string, status: 'CANCELLED' | 'RESOLVED') {
  const e = await ownedEvent(userId, id);
  if (TERMINAL.includes(e.status)) return getEvent(userId, id);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { deviceSettings: true } });
  await prisma.emergencyEvent.update({
    where: { id },
    data: {
      status,
      shareTokenHash: null,
      shareExpiresAt: null,
      ...(status === 'CANCELLED' ? { cancelledAt: new Date() } : { resolvedAt: new Date() }),
    },
  });
  emitToUser(userId, 'emergency:update', { id, status });
  emitToAdmins('emergency:update', { id, status });
  // Follow-up only to contacts who were actually reached (not failed) by the alert.
  const reached = await prisma.notificationAttempt.findMany({
    where: { eventId: id, purpose: 'ALERT', status: { not: 'FAILED' }, contactId: { not: null } },
    select: { contactId: true },
    distinct: ['contactId'],
  });
  const ids = reached.map((r) => r.contactId!) ;
  if (ids.length) {
    const who = alias(user);
    const text = status === 'CANCELLED' ? cancelText(user.preferredLanguage, who) : resolveText(user.preferredLanguage, who);
    const job = notifyContacts(id, userId, () => text, status === 'CANCELLED' ? 'CANCEL' : 'RESOLVE', ids).catch(() => undefined);
    pendingDispatches.add(job);
    job.finally(() => pendingDispatches.delete(job));
  }
  return getEvent(userId, id);
}

export const cancel = (userId: string, id: string) => close(userId, id, 'CANCELLED');
export const resolve = (userId: string, id: string) => close(userId, id, 'RESOLVED');

export async function getEvent(userId: string, id: string) {
  const e = await prisma.emergencyEvent.findFirst({
    where: { id, userId },
    include: {
      notifications: { orderBy: { queuedAt: 'asc' }, include: { contact: true } },
      locations: { orderBy: { capturedAt: 'desc' }, take: 1 },
      audio: { where: { deletedAt: null }, select: { id: true, mimeType: true, sizeBytes: true, durationSec: true, createdAt: true, retentionUntil: true } },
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
    shareExpiresAt: e.shareExpiresAt,
    activatedAt: e.activatedAt,
    cancelledAt: e.cancelledAt,
    resolvedAt: e.resolvedAt,
    lastLocation: last
      ? { coords: decrypt(last.coordsEnc), accuracyM: last.accuracyM, source: last.source, capturedAt: last.capturedAt }
      : null,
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
  const [lat, lng] = last ? decrypt(last.coordsEnc).split(',').map(Number) : [null, null];
  return {
    name: alias(e.user),
    status: e.status,
    activatedAt: e.activatedAt,
    expiresAt: e.shareExpiresAt,
    location: last ? { lat, lng, accuracyM: last.accuracyM, capturedAt: last.capturedAt, source: last.source } : null,
  };
}
