import type { ReportCategory, ReportStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { decryptOpt, encryptOpt, friendlyCode, randomToken, sha256 } from '../utils/crypto.js';
import { CONSENT_VERSIONS, recordConsent } from './consent.service.js';
import { audit } from './audit.service.js';

export interface ReportInput {
  category: ReportCategory;
  description?: string;
  incidentPeriod?: string;
  region?: string;
  anonymous: boolean;
  wantsFollowUp: boolean;
  consent: true;
}

async function uniqueReference(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = `SH-${friendlyCode(4)}-${friendlyCode(4)}`;
    if (!(await prisma.gBVReport.findUnique({ where: { referenceCode: code } }))) return code;
  }
  throw new Error('Could not allocate reference code');
}

/**
 * Creates a confidential report. Reports are NEVER shared automatically: not with
 * organisations, not with authorities. Anonymous reports are not linked to the account;
 * the survivor receives an access key (shown once) to check status later.
 */
export async function createReport(userId: string, input: ReportInput) {
  const referenceCode = await uniqueReference();
  const accessKey = input.anonymous ? randomToken(12) : null;
  const report = await prisma.$transaction(async (tx) => {
    const r = await tx.gBVReport.create({
      data: {
        referenceCode,
        accessKeyHash: accessKey ? sha256(accessKey) : null,
        userId: input.anonymous ? null : userId,
        isAnonymous: input.anonymous,
        category: input.category,
        descriptionEnc: encryptOpt(input.description?.trim() || null),
        incidentPeriod: input.incidentPeriod || null,
        region: input.region || null,
        wantsFollowUp: input.anonymous ? false : input.wantsFollowUp,
        consentVersion: CONSENT_VERSIONS.REPORT_SUBMISSION,
        retentionUntil: new Date(Date.now() + env.REPORT_RETENTION_DAYS * 86400_000),
      },
    });
    // Consent is recorded against the user, but for anonymous reports without subjectId,
    // so the consent log cannot be used to link the user to the anonymous report.
    await recordConsent(userId, 'REPORT_SUBMISSION', true, { tx, subjectId: input.anonymous ? undefined : r.id });
    return r;
  });
  return {
    id: input.anonymous ? null : report.id,
    referenceCode: report.referenceCode,
    accessKey, // shown once; we only keep its hash
    status: report.status,
    isAnonymous: report.isAnonymous,
    createdAt: report.createdAt,
  };
}

const ownerView = (r: Awaited<ReturnType<typeof prisma.gBVReport.findFirstOrThrow>>) => ({
  id: r.id,
  referenceCode: r.referenceCode,
  category: r.category,
  description: decryptOpt(r.descriptionEnc),
  incidentPeriod: r.incidentPeriod,
  region: r.region,
  isAnonymous: r.isAnonymous,
  wantsFollowUp: r.wantsFollowUp,
  status: r.status,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

export async function listMyReports(userId: string) {
  const rows = await prisma.gBVReport.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  return rows.map(ownerView);
}

export async function getMyReport(userId: string, id: string) {
  const r = await prisma.gBVReport.findFirst({ where: { id, userId } });
  if (!r) throw ApiError.notFound('Report not found');
  return ownerView(r);
}

/** Status check for anonymous reports: reference code + access key. Returns status only. */
export async function lookupAnonymous(referenceCode: string, accessKey: string) {
  const r = await prisma.gBVReport.findUnique({ where: { referenceCode: referenceCode.trim().toUpperCase() } });
  if (!r || !r.accessKeyHash || r.accessKeyHash !== sha256(accessKey.trim())) {
    throw ApiError.notFound('No report matches that reference code and key');
  }
  return { referenceCode: r.referenceCode, category: r.category, status: r.status, createdAt: r.createdAt, updatedAt: r.updatedAt };
}

export async function deleteMyReport(userId: string, id: string) {
  const r = await prisma.gBVReport.findFirst({ where: { id, userId } });
  if (!r) throw ApiError.notFound('Report not found');
  await prisma.gBVReport.delete({ where: { id } });
}

// ---------- Admin (permission-gated + audited) ----------

/** Metadata only – no descriptions, no identities. */
export async function adminListReports(params: { status?: ReportStatus; category?: ReportCategory }) {
  const rows = await prisma.gBVReport.findMany({
    where: { status: params.status, category: params.category },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return rows.map((r) => ({
    id: r.id,
    referenceCode: r.referenceCode,
    category: r.category,
    status: r.status,
    isAnonymous: r.isAnonymous,
    region: r.region,
    hasDescription: !!r.descriptionEnc,
    wantsFollowUp: r.wantsFollowUp,
    createdAt: r.createdAt,
  }));
}

/** Viewing report content requires the sensitive permission AND a stated reason; both are audited. */
export async function adminViewReport(actorId: string, id: string, reason: string, ip?: string) {
  const r = await prisma.gBVReport.findUnique({ where: { id } });
  if (!r) throw ApiError.notFound('Report not found');
  await audit({ actorId, action: 'report.view_sensitive', targetType: 'gbv_report', targetId: id, reason, ip });
  return {
    referenceCode: r.referenceCode,
    category: r.category,
    description: decryptOpt(r.descriptionEnc),
    incidentPeriod: r.incidentPeriod,
    region: r.region,
    status: r.status,
    isAnonymous: r.isAnonymous,
    wantsFollowUp: r.wantsFollowUp,
    createdAt: r.createdAt,
  };
}

export async function adminUpdateReportStatus(actorId: string, id: string, status: ReportStatus, ip?: string) {
  const r = await prisma.gBVReport.update({ where: { id }, data: { status } });
  await audit({ actorId, action: 'report.status_update', targetType: 'gbv_report', targetId: id, ip, metadata: { status } });
  return { id: r.id, status: r.status };
}

/** Retention: delete reports past their retention date. */
export async function purgeExpiredReports() {
  const res = await prisma.gBVReport.deleteMany({ where: { retentionUntil: { lt: new Date() } } });
  return res.count;
}
