import bcrypt from 'bcryptjs';
import type { RoleName } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { ApiError } from '../utils/http.js';
import { audit } from './audit.service.js';
import { notificationProviders } from './notification.service.js';
import { assistantInfo } from './assistant/index.js';
import { disconnectUser } from '../realtime/socket.js';
import { env } from '../config/env.js';

/** Counts below this are suppressed in breakdowns that could identify individuals. */
const MIN_CELL = 5;

const pseudonym = (id: string) => `U-${id.slice(0, 6).toUpperCase()}`;

export async function overview() {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [users, orgsVerified, orgsPending, activeAlerts, alerts30, reports30, referralsOpen, notif] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.supportOrganization.count({ where: { verificationStatus: 'VERIFIED' } }),
    prisma.supportOrganization.count({ where: { verificationStatus: 'PENDING' } }),
    prisma.emergencyEvent.count({ where: { status: { in: ['ACTIVATED', 'PROCESSING', 'NOTIFICATION_SENT', 'DELIVERED'] } } }),
    prisma.emergencyEvent.count({ where: { activatedAt: { gte: since } } }),
    prisma.gBVReport.count({ where: { createdAt: { gte: since } } }),
    prisma.referral.count({ where: { status: { in: ['SUBMITTED', 'PENDING', 'ACCEPTED', 'IN_PROGRESS'] } } }),
    prisma.notificationAttempt.groupBy({ by: ['status'], _count: true, where: { queuedAt: { gte: since } } }),
  ]);
  return {
    users,
    organizations: { verified: orgsVerified, pending: orgsPending },
    activeAlerts,
    alertsLast30d: alerts30,
    reportsLast30d: reports30,
    openReferrals: referralsOpen,
    notificationStatus: Object.fromEntries(notif.map((n) => [n.status, n._count])),
    integrations: {
      ...notificationProviders(),
      assistant: assistantInfo(),
      simulatorEnabled: env.ENABLE_SIMULATOR,
    },
    mode: env.APP_MODE,
    pendingResponderApplications: await prisma.responderProfile.count({ where: { status: { in: ['APPLIED', 'UNDER_REVIEW'] } } }),
    pendingCallbacks: await prisma.callbackRequest.count({ where: { status: 'PENDING' } }),
  };
}

export async function analytics() {
  const days = 14;
  const since = new Date(Date.now() - days * 86400_000);
  const [byCategory, byStatus, referralsByStatus, referralsByCategory, alerts, byTrigger, byRegion] = await Promise.all([
    prisma.gBVReport.groupBy({ by: ['category'], _count: true }),
    prisma.gBVReport.groupBy({ by: ['status'], _count: true }),
    prisma.referral.groupBy({ by: ['status'], _count: true }),
    prisma.referral.groupBy({ by: ['serviceCategory'], _count: true }),
    prisma.emergencyEvent.findMany({ where: { activatedAt: { gte: since } }, select: { activatedAt: true, status: true } }),
    prisma.emergencyEvent.groupBy({ by: ['trigger'], _count: true }),
    prisma.gBVReport.groupBy({ by: ['region'], _count: true }),
  ]);
  const series: { date: string; alerts: number; resolved: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    const dayAlerts = alerts.filter((a) => a.activatedAt.toISOString().slice(0, 10) === d);
    series.push({ date: d, alerts: dayAlerts.length, resolved: dayAlerts.filter((a) => a.status === 'RESOLVED').length });
  }
  return {
    reportsByCategory: byCategory.map((r) => ({ key: r.category, count: r._count })),
    reportsByStatus: byStatus.map((r) => ({ key: r.status, count: r._count })),
    referralsByStatus: referralsByStatus.map((r) => ({ key: r.status, count: r._count })),
    referralsByCategory: referralsByCategory.map((r) => ({ key: r.serviceCategory, count: r._count })),
    alertsByTrigger: byTrigger.map((r) => ({ key: r.trigger, count: r._count })),
    reportsByRegion: byRegion
      .filter((r) => r.region)
      .map((r) => ({ key: r.region!, count: r._count >= MIN_CELL ? r._count : null, suppressed: r._count < MIN_CELL })),
    alertsDaily: series,
    minCellSize: MIN_CELL,
  };
}

export async function listUsers(params: { q?: string; role?: RoleName; page: number; pageSize: number }) {
  const where = {
    deletedAt: null,
    role: params.role ? { name: params.role } : undefined,
    ...(params.q ? { OR: [{ email: { contains: params.q } }, { displayName: { contains: params.q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: { role: true, organization: { select: { name: true } } },
    }),
    prisma.user.count({ where }),
  ]);
  // No phone numbers, contacts, reports or locations are exposed here.
  return { total, items: rows.map((u) => ({
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role.name,
    organization: u.organization?.name ?? null,
    isActive: u.isActive,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  })) };
}

export async function setUserActive(actorId: string, userId: string, isActive: boolean, reason: string) {
  if (actorId === userId) throw ApiError.badRequest('You cannot deactivate your own account');
  await prisma.user.update({ where: { id: userId }, data: { isActive } });
  if (!isActive) {
    await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    disconnectUser(userId);
  }
  await audit({ actorId, action: isActive ? 'user.activate' : 'user.deactivate', targetType: 'user', targetId: userId, reason });
}

export async function createStaffUser(actorId: string, data: { email: string; displayName: string; password: string; role: 'ORG_STAFF' | 'ADMIN'; organizationId?: string }) {
  if (data.role === 'ORG_STAFF' && !data.organizationId) throw ApiError.badRequest('Organisation staff must belong to an organisation');
  const role = await prisma.role.findUniqueOrThrow({ where: { name: data.role } });
  const user = await prisma.user.create({
    data: {
      email: data.email.toLowerCase().trim(),
      displayName: data.displayName.trim(),
      passwordHash: await bcrypt.hash(data.password, 12),
      roleId: role.id,
      organizationId: data.role === 'ORG_STAFF' ? data.organizationId : null,
    },
  });
  await audit({ actorId, action: 'user.create_staff', targetType: 'user', targetId: user.id, metadata: { role: data.role } });
  return { id: user.id, email: user.email };
}

/** Operational monitoring with pseudonymous user references — no names, no locations. */
export async function listEmergencies(params: { status?: string; page: number; pageSize: number }) {
  const where = params.status ? { status: params.status as never } : {};
  const [rows, total] = await Promise.all([
    prisma.emergencyEvent.findMany({
      where,
      orderBy: { activatedAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: {
        notifications: { select: { status: true, channel: true, isSimulated: true } },
        assignments: { select: { status: true } },
      },
    }),
    prisma.emergencyEvent.count({ where }),
  ]);
  return { total, items: rows.map((e) => {
    const counts: Record<string, number> = {};
    for (const n of e.notifications) counts[n.status] = (counts[n.status] ?? 0) + 1;
    return {
      id: e.id,
      user: pseudonym(e.userId),
      status: e.status,
      trigger: e.trigger,
      isSimulated: e.isSimulated,
      locationShared: e.locationShared,
      activatedAt: e.activatedAt,
      closedAt: e.cancelledAt ?? e.resolvedAt,
      notifications: counts,
      responderAssist: e.responderAssist,
      responderAssigned: e.assignments.some((a) => ['ACCEPTED', 'EN_ROUTE', 'SUPPORTING', 'COMPLETED'].includes(a.status)),
    };
  }) };
}

/** Operational health for admins: DB latency, integration modes, queues. No personal data. */
export async function systemHealth() {
  const t0 = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - t0;
  const [pendingCallbacks, pendingResponders, expiringResponders, activeAssignments] = await Promise.all([
    prisma.callbackRequest.count({ where: { status: 'PENDING' } }),
    prisma.responderProfile.count({ where: { status: { in: ['APPLIED', 'UNDER_REVIEW'] } } }),
    prisma.responderProfile.count({ where: { status: 'APPROVED', verificationExpiresAt: { lt: new Date(Date.now() + 30 * 86400_000) } } }),
    prisma.responderAssignment.count({ where: { status: { in: ['ACCEPTED', 'EN_ROUTE', 'SUPPORTING'] } } }),
  ]);
  return {
    mode: env.APP_MODE,
    database: { ok: true, latencyMs: dbLatencyMs },
    integrations: { ...notificationProviders(), ivr: { provider: env.IVR_PROVIDER, simulated: true }, assistant: assistantInfo(), simulatorEnabled: env.ENABLE_SIMULATOR },
    queues: { pendingCallbacks, pendingResponders, expiringResponders, activeAssignments },
    lastRetentionRun: retentionState.lastRun,
    uptimeSec: Math.round(process.uptime()),
  };
}

export const retentionState: { lastRun: Date | null } = { lastRun: null };
