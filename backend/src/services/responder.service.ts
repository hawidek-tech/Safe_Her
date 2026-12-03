import bcrypt from 'bcryptjs';
import type { AssignmentStatus, Prisma, ResponderStatus, ResponderType, RoleName, TrainingStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env, isDemo } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { decryptOpt, encrypt, encryptOpt } from '../utils/crypto.js';
import { distanceKm, parseCoords, roundKm } from '../utils/geo.js';
import { audit } from './audit.service.js';
import { emitToAdmins, emitToResponderUser, emitToUser, disconnectUser } from '../realtime/socket.js';

/**
 * Verified responder network.
 * - Registering only creates a RESPONDER_APPLICANT with no access to anyone's data.
 * - An admin must verify identity, record completed training and approve; only then does the
 *   role become VERIFIED_VOLUNTEER / SUPPORT_WORKER. Verification expires and must be renewed.
 * - Offers go to at most RESPONDER_MAX_OFFERS eligible responders and reveal only a rounded
 *   distance or matched service area. Details (alias, area, location if shared) are visible only
 *   to the ONE responder whose acceptance wins, and only while the alert is active.
 * - Responders must never pursue, confront or investigate anyone (boundaries agreement).
 */

const ACTIVE_ASSIGNMENT: AssignmentStatus[] = ['ACCEPTED', 'EN_ROUTE', 'SUPPORTING'];
const RESPONDER_ROLES: RoleName[] = ['VERIFIED_VOLUNTEER', 'SUPPORT_WORKER'];
const BCRYPT_ROUNDS = 12;

type Tx = Prisma.TransactionClient;

// ---------------------------------------------------------------- application

export interface ApplicationInput {
  email: string;
  password: string;
  displayName: string;
  type: ResponderType;
  organizationId?: string;
  qualifications: string;
  trainingStatus: TrainingStatus;
  serviceAreas: string[];
  languages: string[];
  availabilityNotes?: string;
  agreeConfidentiality: true;
  agreeBoundaries: true;
}

export async function apply(input: ApplicationInput) {
  const email = input.email.toLowerCase().trim();
  if (await prisma.user.findUnique({ where: { email } })) throw ApiError.conflict('An account with this email already exists');
  if (input.organizationId && !(await prisma.supportOrganization.findUnique({ where: { id: input.organizationId } }))) {
    throw ApiError.badRequest('Organisation not found');
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'RESPONDER_APPLICANT' } });
  const now = new Date();
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
        displayName: input.displayName.trim(),
        roleId: role.id,
        responderProfile: {
          create: {
            type: input.type,
            organizationId: input.organizationId ?? null,
            qualificationsEnc: encrypt(input.qualifications.trim()),
            trainingStatus: input.trainingStatus,
            serviceAreas: input.serviceAreas,
            languages: input.languages,
            availabilityNotes: input.availabilityNotes?.trim() || null,
            confidentialityAgreedAt: now,
            boundariesAgreedAt: now,
          },
        },
      },
    });
    return u;
  });
  emitToAdmins('responder:application', { id: user.id });
  return { userId: user.id, status: 'APPLIED' as ResponderStatus };
}

function profileView(p: Prisma.ResponderProfileGetPayload<{ include: { organization: true } }>) {
  return {
    id: p.id,
    type: p.type,
    status: p.status,
    organization: p.organization ? { id: p.organization.id, name: p.organization.name, isDemo: p.organization.isDemo } : null,
    trainingStatus: p.trainingStatus,
    trainingCompletedAt: p.trainingCompletedAt,
    serviceAreas: p.serviceAreas as string[],
    languages: p.languages as string[],
    availabilityNotes: p.availabilityNotes,
    identityVerified: !!p.identityVerifiedAt,
    verificationExpiresAt: p.verificationExpiresAt,
    decisionReason: p.status === 'REJECTED' || p.status === 'SUSPENDED' || p.status === 'REVOKED' ? p.decisionReason : null,
    isAvailable: p.isAvailable && (!p.availableUntil || p.availableUntil > new Date()),
    availableUntil: p.availableUntil,
    createdAt: p.createdAt,
  };
}

async function myProfile(userId: string) {
  const p = await prisma.responderProfile.findUnique({ where: { userId }, include: { organization: true } });
  if (!p) throw ApiError.notFound('No responder application found for this account');
  return p;
}

export async function getMine(userId: string) {
  return profileView(await myProfile(userId));
}

const isCurrentlyVerified = (p: { status: ResponderStatus; verificationExpiresAt: Date | null }) =>
  p.status === 'APPROVED' && !!p.verificationExpiresAt && p.verificationExpiresAt > new Date();

export async function updateMine(userId: string, data: { serviceAreas?: string[]; languages?: string[]; availabilityNotes?: string }) {
  const p = await myProfile(userId);
  const updated = await prisma.responderProfile.update({
    where: { id: p.id },
    data: { serviceAreas: data.serviceAreas, languages: data.languages, availabilityNotes: data.availabilityNotes },
    include: { organization: true },
  });
  return profileView(updated);
}

export async function setAvailability(userId: string, input: { available: boolean; hours?: number; lat?: number; lng?: number }) {
  const p = await myProfile(userId);
  if (input.available && !isCurrentlyVerified(p)) throw ApiError.forbidden('Only currently verified responders can go available');
  const updated = await prisma.responderProfile.update({
    where: { id: p.id },
    data: input.available
      ? {
          isAvailable: true,
          availableUntil: new Date(Date.now() + (input.hours ?? 4) * 3600_000),
          baseLocationEnc: typeof input.lat === 'number' && typeof input.lng === 'number' ? encrypt(`${input.lat.toFixed(4)},${input.lng.toFixed(4)}`) : null,
        }
      : { isAvailable: false, availableUntil: null, baseLocationEnc: null },
    include: { organization: true },
  });
  return profileView(updated);
}

// ---------------------------------------------------------------- matching

async function expireStaleOffers(db: Tx | typeof prisma = prisma) {
  await db.responderAssignment.updateMany({
    where: { status: 'OFFERED', offeredAt: { lt: new Date(Date.now() - env.RESPONDER_OFFER_TTL_MIN * 60_000) } },
    data: { status: 'EXPIRED', closedAt: new Date() },
  });
}

/**
 * Finds eligible verified responders for an alert and creates OFFERED assignments.
 * Eligibility: APPROVED + unexpired verification + training completed + available + active account,
 * and within RESPONDER_RADIUS_KM of a precise/approximate fix, or serving the survivor's chosen area.
 * Language match ranks higher. Responders already offered this event are skipped.
 */
export async function offerToResponders(eventId: string) {
  const event = await prisma.emergencyEvent.findUnique({
    where: { id: eventId },
    include: { user: true, locations: { orderBy: { capturedAt: 'desc' }, take: 1 }, assignments: true },
  });
  if (!event || !event.responderAssist || ['CANCELLED', 'RESOLVED'].includes(event.status)) return { offered: 0, reason: 'inactive' };
  if (event.assignments.some((a) => ACTIVE_ASSIGNMENT.includes(a.status))) return { offered: 0, reason: 'already_assigned' };

  const loc = event.locations[0];
  const coords = parseCoords(decryptOpt(loc?.coordsEnc));
  const area = decryptOpt(loc?.areaLabelEnc)?.toLowerCase() ?? null;
  if (!coords && !area) return { offered: 0, reason: 'no_location' };

  const now = new Date();
  const candidates = await prisma.responderProfile.findMany({
    where: {
      status: 'APPROVED',
      trainingStatus: 'COMPLETED',
      isAvailable: true,
      verificationExpiresAt: { gt: now },
      OR: [{ availableUntil: null }, { availableUntil: { gt: now } }],
      user: { isActive: true, deletedAt: null, role: { name: { in: RESPONDER_ROLES } } },
      id: { notIn: event.assignments.map((a) => a.responderId) },
      NOT: { userId: event.userId },
    },
  });

  const lang = event.user.preferredLanguage;
  const ranked = candidates
    .map((r) => {
      const base = parseCoords(decryptOpt(r.baseLocationEnc));
      const areas = (r.serviceAreas as string[]).map((a) => a.toLowerCase());
      const km = coords && base ? distanceKm(coords, base) : null;
      const inArea = !!area && areas.some((a) => area.includes(a) || a.includes(area));
      const eligible = (km !== null && km <= env.RESPONDER_RADIUS_KM) || inArea;
      return { r, km, eligible, speaks: (r.languages as string[]).includes(lang) };
    })
    .filter((x) => x.eligible)
    .sort((a, b) => Number(b.speaks) - Number(a.speaks) || (a.km ?? 999) - (b.km ?? 999))
    .slice(0, env.RESPONDER_MAX_OFFERS);

  if (!ranked.length) return { offered: 0, reason: 'none_eligible' };

  await prisma.responderAssignment.createMany({
    data: ranked.map((x) => ({ eventId, responderId: x.r.id, distanceKm: x.km !== null ? roundKm(x.km) : null, isSimulated: isDemo })),
    skipDuplicates: true,
  });
  for (const x of ranked) emitToResponderUser(x.r.userId, 'responder:offer', { eventId });
  emitToUser(event.userId, 'emergency:update', { id: eventId, status: event.status });
  await audit({ actorId: null, action: 'responder.offers_created', targetType: 'emergency_event', targetId: eventId, metadata: { count: ranked.length } });
  return { offered: ranked.length, reason: 'ok' };
}

/** Closes all assignments when the survivor cancels or resolves; ends responder access. */
export async function closeAssignmentsForEvent(tx: Tx, eventId: string, eventStatus: 'CANCELLED' | 'RESOLVED') {
  const now = new Date();
  await tx.responderAssignment.updateMany({ where: { eventId, status: 'OFFERED' }, data: { status: 'CANCELLED', closedAt: now } });
  await tx.responderAssignment.updateMany({
    where: { eventId, status: { in: ACTIVE_ASSIGNMENT } },
    data: { status: eventStatus === 'RESOLVED' ? 'COMPLETED' : 'CANCELLED', closedAt: now },
  });
  const affected = await tx.responderAssignment.findMany({ where: { eventId }, include: { responder: true } });
  for (const a of affected) emitToResponderUser(a.responder.userId, 'responder:update', { assignmentId: a.id });
}

/** What the SURVIVOR sees about responders on her alert. */
export function survivorAssignmentView(
  assignments: Prisma.ResponderAssignmentGetPayload<{ include: { responder: { include: { user: true; organization: true } } } }>[],
) {
  const visible = assignments.filter((a) => [...ACTIVE_ASSIGNMENT, 'COMPLETED'].includes(a.status));
  return {
    offered: assignments.filter((a) => a.status === 'OFFERED').length,
    assigned: visible.map((a) => ({
      id: a.id,
      status: a.status,
      firstName: a.responder.user.displayName.split(' ')[0],
      type: a.responder.type,
      organization: a.responder.organization?.name ?? null,
      isSimulated: a.isSimulated,
      respondedAt: a.respondedAt,
    })),
  };
}

// ---------------------------------------------------------------- responder actions

async function myAssignment(userId: string, assignmentId: string) {
  const p = await myProfile(userId);
  const a = await prisma.responderAssignment.findFirst({ where: { id: assignmentId, responderId: p.id } });
  if (!a) throw ApiError.notFound('Request not found');
  return { p, a };
}

export async function listAssignments(userId: string) {
  const p = await myProfile(userId);
  await expireStaleOffers();
  const rows = await prisma.responderAssignment.findMany({
    where: { responderId: p.id },
    orderBy: { offeredAt: 'desc' },
    take: 50,
    include: { event: { include: { user: true } } },
  });
  return rows.map((a) => ({
    id: a.id,
    status: a.status,
    distanceKm: a.distanceKm,
    // Before acceptance only non-identifying context is shown.
    language: a.event.user.preferredLanguage,
    isSimulated: a.isSimulated,
    offeredAt: a.offeredAt,
    respondedAt: a.respondedAt,
    closedAt: a.closedAt,
    expiresAt: a.status === 'OFFERED' ? new Date(a.offeredAt.getTime() + env.RESPONDER_OFFER_TTL_MIN * 60_000) : null,
  }));
}

/** Full detail only for the assigned responder while the assignment is active. */
export async function getAssignmentDetail(userId: string, assignmentId: string) {
  const { a } = await myAssignment(userId, assignmentId);
  if (!ACTIVE_ASSIGNMENT.includes(a.status)) throw ApiError.forbidden('Details are only available while you are assigned');
  const event = await prisma.emergencyEvent.findUniqueOrThrow({
    where: { id: a.eventId },
    include: { user: { include: { deviceSettings: true } }, locations: { orderBy: { capturedAt: 'desc' }, take: 1 } },
  });
  const last = event.locations[0];
  await audit({ actorId: userId, action: 'responder.view_assignment', targetType: 'responder_assignment', targetId: a.id });
  return {
    id: a.id,
    status: a.status,
    alias: event.user.deviceSettings?.shareNameInAlerts === false ? null : event.user.displayName.split(' ')[0],
    language: event.user.preferredLanguage,
    activatedAt: event.activatedAt,
    eventStatus: event.status,
    location:
      event.locationShared && last
        ? { coords: decryptOpt(last.coordsEnc), area: decryptOpt(last.areaLabelEnc), isApproximate: last.isApproximate, accuracyM: last.accuracyM, capturedAt: last.capturedAt }
        : null,
    distanceKm: a.distanceKm,
    isSimulated: a.isSimulated,
  };
}

/**
 * Accept/decline an offer. Acceptance locks the event row so only ONE responder can win;
 * remaining offers expire.
 */
export async function respond(userId: string, assignmentId: string, decision: 'ACCEPT' | 'DECLINE') {
  const { p, a } = await myAssignment(userId, assignmentId);
  if (!isCurrentlyVerified(p)) throw ApiError.forbidden('Your verification is not current');
  if (decision === 'DECLINE') {
    if (a.status !== 'OFFERED') throw ApiError.badRequest('This request is no longer open');
    await prisma.responderAssignment.update({ where: { id: a.id }, data: { status: 'DECLINED', respondedAt: new Date(), closedAt: new Date() } });
    return { status: 'DECLINED' as AssignmentStatus };
  }
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`EmergencyEvent\` WHERE id = ${a.eventId} FOR UPDATE`;
    await expireStaleOffers(tx);
    const fresh = await tx.responderAssignment.findUniqueOrThrow({ where: { id: a.id } });
    const event = await tx.emergencyEvent.findUniqueOrThrow({ where: { id: a.eventId } });
    if (fresh.status !== 'OFFERED' || ['CANCELLED', 'RESOLVED'].includes(event.status)) {
      throw ApiError.conflict('This request is no longer open');
    }
    const taken = await tx.responderAssignment.count({ where: { eventId: a.eventId, status: { in: ACTIVE_ASSIGNMENT } } });
    if (taken > 0) throw ApiError.conflict('Another responder has already accepted this request');
    const now = new Date();
    await tx.responderAssignment.update({ where: { id: a.id }, data: { status: 'ACCEPTED', respondedAt: now } });
    await tx.responderAssignment.updateMany({ where: { eventId: a.eventId, status: 'OFFERED' }, data: { status: 'EXPIRED', closedAt: now } });
    return event;
  });
  await audit({ actorId: userId, action: 'responder.accept', targetType: 'emergency_event', targetId: a.eventId });
  emitToUser(outcome.userId, 'emergency:update', { id: a.eventId, status: outcome.status });
  return { status: 'ACCEPTED' as AssignmentStatus };
}

const NEXT: Partial<Record<AssignmentStatus, AssignmentStatus[]>> = {
  ACCEPTED: ['EN_ROUTE', 'SUPPORTING', 'COMPLETED', 'CANCELLED'],
  EN_ROUTE: ['SUPPORTING', 'COMPLETED', 'CANCELLED'],
  SUPPORTING: ['COMPLETED', 'CANCELLED'],
};

export async function updateAssignmentStatus(userId: string, assignmentId: string, status: AssignmentStatus) {
  const { a } = await myAssignment(userId, assignmentId);
  if (!(NEXT[a.status] ?? []).includes(status)) throw ApiError.badRequest(`Cannot change ${a.status} to ${status}`);
  const closing = status === 'COMPLETED' || status === 'CANCELLED';
  await prisma.responderAssignment.update({ where: { id: a.id }, data: { status, ...(closing ? { closedAt: new Date() } : {}) } });
  await audit({ actorId: userId, action: `responder.status_${status.toLowerCase()}`, targetType: 'emergency_event', targetId: a.eventId });
  const event = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: a.eventId } });
  emitToUser(event.userId, 'emergency:update', { id: event.id, status: event.status });
  // A responder who withdraws frees the alert for another responder.
  if (status === 'CANCELLED') await offerToResponders(a.eventId);
  return { status };
}

// ---------------------------------------------------------------- admin verification

export async function adminList(params: { status?: ResponderStatus; page: number; pageSize: number }) {
  const where = params.status ? { status: params.status } : {};
  const [rows, total] = await Promise.all([
    prisma.responderProfile.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: { user: true, organization: true },
    }),
    prisma.responderProfile.count({ where }),
  ]);
  return {
    items: rows.map((p) => ({
      ...profileView(p),
      applicant: { email: p.user.email, displayName: p.user.displayName, isActive: p.user.isActive },
      reviewedAt: p.reviewedAt,
    })),
    total,
  };
}

export async function adminGet(actorId: string, id: string) {
  const p = await prisma.responderProfile.findUnique({ where: { id }, include: { user: true, organization: true } });
  if (!p) throw ApiError.notFound('Application not found');
  await audit({ actorId, action: 'responder.view_application', targetType: 'responder_profile', targetId: id });
  return {
    ...profileView(p),
    applicant: { email: p.user.email, displayName: p.user.displayName, isActive: p.user.isActive },
    qualifications: decryptOpt(p.qualificationsEnc),
    confidentialityAgreedAt: p.confidentialityAgreedAt,
    boundariesAgreedAt: p.boundariesAgreedAt,
    reviewedAt: p.reviewedAt,
    decisionReason: p.decisionReason,
  };
}

export type ReviewAction = 'START_REVIEW' | 'VERIFY_IDENTITY' | 'SET_TRAINING' | 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REVOKE' | 'RENEW';

export async function adminReview(
  actorId: string,
  id: string,
  input: { action: ReviewAction; reason: string; trainingStatus?: TrainingStatus; trainingCompletedAt?: string },
) {
  const p = await prisma.responderProfile.findUnique({ where: { id } });
  if (!p) throw ApiError.notFound('Application not found');
  const now = new Date();
  const months = env.RESPONDER_VERIFICATION_MONTHS;
  const expiry = new Date(now.getTime() + months * 30 * 86400_000);
  let data: Prisma.ResponderProfileUpdateInput = { reviewedById: actorId, reviewedAt: now, decisionReason: input.reason };
  let newRole: RoleName | null = null;

  switch (input.action) {
    case 'START_REVIEW':
      if (p.status !== 'APPLIED') throw ApiError.badRequest('Only new applications can be moved to review');
      data.status = 'UNDER_REVIEW';
      break;
    case 'VERIFY_IDENTITY':
      data.identityVerifiedAt = now;
      break;
    case 'SET_TRAINING':
      if (!input.trainingStatus) throw ApiError.badRequest('Training status is required');
      data.trainingStatus = input.trainingStatus;
      data.trainingCompletedAt = input.trainingStatus === 'COMPLETED' ? (input.trainingCompletedAt ? new Date(input.trainingCompletedAt) : now) : null;
      break;
    case 'APPROVE':
      if (!['APPLIED', 'UNDER_REVIEW'].includes(p.status)) throw ApiError.badRequest('Only pending applications can be approved');
      if (!p.identityVerifiedAt) throw ApiError.badRequest('Verify the applicant’s identity before approval');
      if (p.trainingStatus !== 'COMPLETED') throw ApiError.badRequest('Training must be completed before approval');
      data = { ...data, status: 'APPROVED', verificationExpiresAt: expiry };
      newRole = p.type === 'SUPPORT_WORKER' ? 'SUPPORT_WORKER' : 'VERIFIED_VOLUNTEER';
      break;
    case 'RENEW':
      if (p.status !== 'APPROVED') throw ApiError.badRequest('Only approved responders can be renewed');
      if (p.trainingStatus !== 'COMPLETED') throw ApiError.badRequest('Training must be current to renew');
      data.verificationExpiresAt = expiry;
      break;
    case 'REJECT':
      if (!['APPLIED', 'UNDER_REVIEW'].includes(p.status)) throw ApiError.badRequest('Only pending applications can be rejected');
      data.status = 'REJECTED';
      break;
    case 'SUSPEND':
    case 'REVOKE':
      data = { ...data, status: input.action === 'SUSPEND' ? 'SUSPENDED' : 'REVOKED', isAvailable: false, availableUntil: null, baseLocationEnc: null };
      newRole = 'RESPONDER_APPLICANT';
      break;
  }

  await prisma.$transaction(async (tx) => {
    await tx.responderProfile.update({ where: { id }, data });
    if (newRole) {
      const role = await tx.role.findUniqueOrThrow({ where: { name: newRole } });
      await tx.user.update({ where: { id: p.userId }, data: { roleId: role.id } });
      // Role changes take effect immediately: revoke sessions so the user signs in again.
      await tx.session.updateMany({ where: { userId: p.userId, revokedAt: null }, data: { revokedAt: now } });
    }
    if (input.action === 'SUSPEND' || input.action === 'REVOKE') {
      await tx.responderAssignment.updateMany({
        where: { responderId: id, status: { in: ['OFFERED', ...ACTIVE_ASSIGNMENT] } },
        data: { status: 'CANCELLED', closedAt: now },
      });
    }
  });
  if (newRole) disconnectUser(p.userId);
  await audit({ actorId, action: `responder.${input.action.toLowerCase()}`, targetType: 'responder_profile', targetId: id, reason: input.reason });
  return adminGet(actorId, id);
}

export const expireOffersJob = () => expireStaleOffers();
