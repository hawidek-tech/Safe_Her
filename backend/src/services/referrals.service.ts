import type { ReferralStatus, RoleName } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { ApiError } from '../utils/http.js';
import { decrypt, decryptOpt, encrypt, encryptOpt } from '../utils/crypto.js';
import { recordConsent } from './consent.service.js';
import { audit } from './audit.service.js';
import { emitToOrg, emitToUser, emitToAdmins } from '../realtime/socket.js';

export interface ReferralInput {
  organizationId: string;
  message?: string;
  shareDisplayName: boolean;
  sharePhone: boolean;
  preferredContact: 'PLATFORM' | 'PHONE';
  /** Optional, explicit: attach one of the survivor's own linked reports. Never automatic. */
  reportId?: string;
  consent: true;
}

/** Which transitions an organisation may perform. Survivors can only withdraw. */
const ORG_TRANSITIONS: Partial<Record<ReferralStatus, ReferralStatus[]>> = {
  SUBMITTED: ['PENDING', 'ACCEPTED', 'DECLINED'],
  PENDING: ['ACCEPTED', 'DECLINED'],
  ACCEPTED: ['IN_PROGRESS', 'COMPLETED'],
  IN_PROGRESS: ['COMPLETED'],
};

/** Preview of exactly what will be shared — shown to the survivor before they consent. */
export async function previewShare(userId: string, input: Omit<ReferralInput, 'consent'>) {
  const [user, org] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.supportOrganization.findUnique({ where: { id: input.organizationId } }),
  ]);
  if (!org || org.verificationStatus === 'SUSPENDED') throw ApiError.notFound('Organisation not found');
  let report = null;
  if (input.reportId) {
    const r = await prisma.gBVReport.findFirst({ where: { id: input.reportId, userId } });
    if (!r) throw ApiError.notFound('Report not found');
    // Security audit F2: the preview must show EVERYTHING orgView() later gives the organisation.
    report = {
      referenceCode: r.referenceCode,
      category: r.category,
      incidentPeriod: r.incidentPeriod,
      region: r.region,
      description: decryptOpt(r.descriptionEnc),
      includesDescription: !!r.descriptionEnc,
    };
  }
  const phone = decryptOpt(user.phoneEnc);
  return {
    organization: { id: org.id, name: org.name, isDemo: org.isDemo, verificationStatus: org.verificationStatus },
    fields: {
      serviceCategory: org.category,
      displayName: input.shareDisplayName ? user.displayName : null,
      phone: input.sharePhone ? phone : null,
      message: input.message?.trim() || null,
      preferredContact: input.preferredContact,
      report,
    },
    phoneAvailable: !!phone,
    neverShared: ['email', 'GPS or live location', 'emergency contacts', 'audio recordings', 'other reports'],
  };
}

export async function createReferral(userId: string, input: ReferralInput) {
  const preview = await previewShare(userId, input);
  const org = await prisma.supportOrganization.findUniqueOrThrow({ where: { id: input.organizationId } });
  if (!org.acceptsReferrals) throw ApiError.badRequest('This organisation is not accepting referrals right now');
  if (input.sharePhone && !preview.phoneAvailable) throw ApiError.badRequest('Add a phone number in Settings to share it');
  if (input.preferredContact === 'PHONE' && !input.sharePhone) {
    throw ApiError.badRequest('To be contacted by phone, please allow sharing your phone number');
  }

  const referral = await prisma.$transaction(async (tx) => {
    const consent = await recordConsent(userId, 'REFERRAL_SHARE', true, {
      tx,
      details: { organizationId: org.id, fields: Object.entries(preview.fields).filter(([, v]) => v).map(([k]) => k) },
    });
    const r = await tx.referral.create({
      data: {
        userId,
        organizationId: org.id,
        serviceCategory: org.category,
        shareDisplayName: input.shareDisplayName,
        sharePhone: input.sharePhone,
        sharedNameEnc: encryptOpt(preview.fields.displayName),
        sharedPhoneEnc: encryptOpt(preview.fields.phone),
        messageEnc: encryptOpt(preview.fields.message),
        preferredContact: input.preferredContact,
        reportId: input.reportId ?? null,
        consentId: consent.id,
        updates: { create: { status: 'SUBMITTED', actorRole: 'SURVIVOR' } },
      },
    });
    await tx.consentRecord.update({ where: { id: consent.id }, data: { subjectId: r.id } });
    return r;
  });
  await audit({ actorId: null, action: 'referral.create', targetType: 'referral', targetId: referral.id, metadata: { organizationId: org.id } });
  emitToOrg(org.id, 'referral:new', { id: referral.id });
  emitToAdmins('referral:new', { id: referral.id });
  return getMyReferral(userId, referral.id);
}

function survivorView(r: Awaited<ReturnType<typeof loadReferral>>) {
  return {
    id: r.id,
    status: r.status,
    serviceCategory: r.serviceCategory,
    organization: { id: r.organization.id, name: r.organization.name, isDemo: r.organization.isDemo, phone: r.organization.phone },
    shared: {
      displayName: r.shareDisplayName,
      phone: r.sharePhone,
      message: decryptOpt(r.messageEnc),
      reportReference: r.report?.referenceCode ?? null,
    },
    preferredContact: r.preferredContact,
    updates: r.updates.map((u) => ({ status: u.status, note: decryptOpt(u.noteEnc), actorRole: u.actorRole, createdAt: u.createdAt })),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

const loadReferral = (where: { id: string; userId?: string; organizationId?: string }) =>
  prisma.referral.findFirstOrThrow({
    where,
    include: { organization: true, report: true, updates: { orderBy: { createdAt: 'asc' } } },
  });

export async function listMyReferrals(userId: string) {
  const rows = await prisma.referral.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { organization: true, report: true, updates: { orderBy: { createdAt: 'asc' } } },
  });
  return rows.map(survivorView);
}

export async function getMyReferral(userId: string, id: string) {
  const r = await prisma.referral.findFirst({ where: { id, userId } });
  if (!r) throw ApiError.notFound('Referral not found');
  return survivorView(await loadReferral({ id, userId }));
}

/** Withdrawing revokes the organisation's access to shared details. */
export async function withdraw(userId: string, id: string) {
  const r = await prisma.referral.findFirst({ where: { id, userId } });
  if (!r) throw ApiError.notFound('Referral not found');
  if (['COMPLETED', 'DECLINED', 'WITHDRAWN'].includes(r.status)) throw ApiError.badRequest('This referral is already closed');
  await prisma.referral.update({
    where: { id },
    data: {
      status: 'WITHDRAWN',
      sharedNameEnc: null,
      sharedPhoneEnc: null,
      messageEnc: null,
      reportId: null,
      updates: { create: { status: 'WITHDRAWN', actorRole: 'SURVIVOR' } },
    },
  });
  await recordConsent(userId, 'REFERRAL_SHARE', false, { subjectId: id });
  await audit({ actorId: null, action: 'referral.withdraw', targetType: 'referral', targetId: id });
  emitToOrg(r.organizationId, 'referral:update', { id, status: 'WITHDRAWN' });
  return getMyReferral(userId, id);
}

// ---------- Organisation side ----------

function orgView(r: Awaited<ReturnType<typeof loadReferral>>, detail: boolean) {
  const closed = r.status === 'WITHDRAWN';
  return {
    id: r.id,
    // A short, non-identifying case code for the organisation's records.
    caseCode: `RF-${r.id.slice(0, 8).toUpperCase()}`,
    status: r.status,
    serviceCategory: r.serviceCategory,
    preferredContact: r.preferredContact,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    ...(detail && !closed
      ? {
          shared: {
            displayName: decryptOpt(r.sharedNameEnc),
            phone: decryptOpt(r.sharedPhoneEnc),
            message: decryptOpt(r.messageEnc),
            report: r.report
              ? {
                  referenceCode: r.report.referenceCode,
                  category: r.report.category,
                  incidentPeriod: r.report.incidentPeriod,
                  region: r.report.region,
                  description: r.report.descriptionEnc ? decrypt(r.report.descriptionEnc) : null,
                }
              : null,
          },
          updates: r.updates.map((u) => ({ status: u.status, note: decryptOpt(u.noteEnc), actorRole: u.actorRole, createdAt: u.createdAt })),
        }
      : {}),
  };
}

export async function orgListReferrals(orgId: string, status?: ReferralStatus) {
  const rows = await prisma.referral.findMany({
    where: { organizationId: orgId, status },
    orderBy: { createdAt: 'desc' },
    include: { organization: true, report: true, updates: { orderBy: { createdAt: 'asc' } } },
  });
  return rows.map((r) => orgView(r, false));
}

/** Opening a SUBMITTED referral moves it to PENDING (received, awaiting decision). Access is audited. */
export async function orgGetReferral(orgId: string, actorId: string, id: string) {
  const r = await prisma.referral.findFirst({ where: { id, organizationId: orgId } });
  if (!r) throw ApiError.notFound('Referral not found');
  if (r.status === 'SUBMITTED') {
    await prisma.referral.update({
      where: { id },
      data: { status: 'PENDING', updates: { create: { status: 'PENDING', actorRole: 'ORG_STAFF' } } },
    });
    emitToUser(r.userId, 'referral:update', { id, status: 'PENDING' });
  }
  await audit({ actorId, action: 'referral.view', targetType: 'referral', targetId: id });
  return orgView(await loadReferral({ id, organizationId: orgId }), true);
}

export async function orgUpdateStatus(orgId: string, actorId: string, actorRole: RoleName, id: string, status: ReferralStatus, note?: string) {
  const r = await prisma.referral.findFirst({ where: { id, organizationId: orgId } });
  if (!r) throw ApiError.notFound('Referral not found');
  const allowed = ORG_TRANSITIONS[r.status] ?? [];
  if (!allowed.includes(status)) {
    throw ApiError.badRequest(`Cannot change a ${r.status.toLowerCase()} referral to ${status.toLowerCase()}`);
  }
  await prisma.referral.update({
    where: { id },
    data: { status, updates: { create: { status, actorRole, noteEnc: encryptOpt(note?.trim() || null) } } },
  });
  await audit({ actorId, action: 'referral.status_update', targetType: 'referral', targetId: id, metadata: { from: r.status, to: status } });
  emitToUser(r.userId, 'referral:update', { id, status });
  emitToAdmins('referral:update', { id, status });
  return orgView(await loadReferral({ id, organizationId: orgId }), true);
}

/** Admin oversight: workflow metadata only, never shared personal details. */
export async function adminListReferrals(params: { page: number; pageSize: number }) {
  const [rows, total] = await Promise.all([
    prisma.referral.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: { organization: { select: { name: true, isDemo: true } } },
    }),
    prisma.referral.count(),
  ]);
  return { total, items: rows.map((r) => ({
    id: r.id,
    caseCode: `RF-${r.id.slice(0, 8).toUpperCase()}`,
    status: r.status,
    serviceCategory: r.serviceCategory,
    organization: r.organization.name,
    organizationIsDemo: r.organization.isDemo,
    hasReportAttached: !!r.reportId,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  })) };
}
