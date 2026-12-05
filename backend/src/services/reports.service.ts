import crypto from 'node:crypto';
import type { Prisma, ReportCategory, ReportStatus } from '@prisma/client';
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

const MAX_LOOKUP_FAILURES = 5;
const LOOKUP_LOCK_MINUTES = 15;

/**
 * `client` must be the caller's transaction when there is one: using the global client inside a transaction needs a
 * second pooled connection, and concurrent submissions can then exhaust the pool and time out (P2024).
 */
async function uniqueReference(client: Prisma.TransactionClient = prisma): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = `SH-${friendlyCode(4)}-${friendlyCode(4)}`;
    if (!(await client.gBVReport.findUnique({ where: { referenceCode: code } }))) return code;
  }
  throw new Error('Could not allocate reference code');
}

async function uniqueNumericRef(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = String(crypto.randomInt(10_000_000, 99_999_999));
    if (!(await prisma.gBVReport.findUnique({ where: { numericRef: code } }))) return code;
  }
  throw new Error('Could not allocate numeric reference');
}

/**
 * Creates a confidential report. Reports are NEVER shared automatically: not with organisations,
 * not with authorities.
 * Anonymous reports: not linked to any account, and NO per-user consent row is written (a row
 * with the same timestamp would allow re-linking). The consent version is stored on the report.
 */
export async function createReport(
  userId: string | null,
  input: ReportInput,
  channel: 'WEB' | 'PUBLIC_WEB' = 'WEB',
  /** Run inside the caller's transaction (used by duplicate-submission receipts so both commit together). */
  db?: Prisma.TransactionClient,
) {
  const anonymous = input.anonymous || !userId;
  const referenceCode = await uniqueReference(db);
  const accessKey = anonymous ? randomToken(12) : null;
  const write = async (tx: Prisma.TransactionClient) => {
    const r = await tx.gBVReport.create({
      data: {
        referenceCode,
        accessKeyHash: accessKey ? sha256(accessKey) : null,
        userId: anonymous ? null : userId,
        isAnonymous: anonymous,
        channel,
        category: input.category,
        descriptionEnc: encryptOpt(input.description?.trim() || null),
        incidentPeriod: input.incidentPeriod || null,
        region: input.region || null,
        wantsFollowUp: anonymous ? false : input.wantsFollowUp,
        consentVersion: CONSENT_VERSIONS.REPORT_SUBMISSION,
        retentionUntil: new Date(Date.now() + env.REPORT_RETENTION_DAYS * 86400_000),
      },
    });
    if (!anonymous && userId) await recordConsent(userId, 'REPORT_SUBMISSION', true, { tx, subjectId: r.id });
    return r;
  };
  const report = db ? await write(db) : await prisma.$transaction(write);
  return {
    id: anonymous ? null : report.id,
    referenceCode: report.referenceCode,
    accessKey, // shown once; only its hash is stored
    status: report.status,
    isAnonymous: report.isAnonymous,
    createdAt: report.createdAt,
  };
}

/** Keypad-phone report (USSD/SMS): anonymous, category only, numeric reference + 6-digit PIN. */
export async function createKeypadReport(category: ReportCategory, channel: 'USSD' | 'SMS') {
  const pin = String(crypto.randomInt(100_000, 999_999));
  const numericRef = await uniqueNumericRef();
  await prisma.gBVReport.create({
    data: {
      referenceCode: await uniqueReference(),
      numericRef,
      accessKeyHash: sha256(pin),
      isAnonymous: true,
      channel,
      category,
      consentVersion: CONSENT_VERSIONS.REPORT_SUBMISSION,
      retentionUntil: new Date(Date.now() + env.REPORT_RETENTION_DAYS * 86400_000),
    },
  });
  return { numericRef, pin };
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

/**
 * Status check for anonymous reports: reference (web code or numeric keypad ref) + key/PIN.
 * Returns status only. Repeated failures lock the report's lookup for 15 minutes.
 */
export async function lookupAnonymous(reference: string, accessKey: string) {
  const ref = reference.trim().toUpperCase();
  const r = await prisma.gBVReport.findFirst({ where: /^\d{8}$/.test(ref) ? { numericRef: ref } : { referenceCode: ref } });
  const notFound = ApiError.notFound('No report matches that reference and key');
  if (!r || !r.accessKeyHash) throw notFound;
  if (r.lookupLockedUntil && r.lookupLockedUntil > new Date()) {
    throw new ApiError(429, 'LOCKED', 'Too many attempts. Please try again later.');
  }
  if (r.accessKeyHash !== sha256(accessKey.trim())) {
    const failures = r.failedLookups + 1;
    await prisma.gBVReport.update({
      where: { id: r.id },
      data:
        failures >= MAX_LOOKUP_FAILURES
          ? { failedLookups: 0, lookupLockedUntil: new Date(Date.now() + LOOKUP_LOCK_MINUTES * 60_000) }
          : { failedLookups: failures },
    });
    throw notFound;
  }
  if (r.failedLookups) await prisma.gBVReport.update({ where: { id: r.id }, data: { failedLookups: 0 } });
  return { referenceCode: r.numericRef ?? r.referenceCode, category: r.category, status: r.status, createdAt: r.createdAt, updatedAt: r.updatedAt };
}

/** Withdraw (delete) an anonymous report using its credentials. */
export async function withdrawAnonymous(reference: string, accessKey: string) {
  await lookupAnonymous(reference, accessKey);
  const ref = reference.trim().toUpperCase();
  await prisma.gBVReport.deleteMany({ where: /^\d{8}$/.test(ref) ? { numericRef: ref } : { referenceCode: ref } });
}

export async function deleteMyReport(userId: string, id: string) {
  const r = await prisma.gBVReport.findFirst({ where: { id, userId } });
  if (!r) throw ApiError.notFound('Report not found');
  await prisma.gBVReport.delete({ where: { id } });
}

// ---------- Admin (permission-gated + audited) ----------

/** Metadata only – no descriptions, no identities. */
export async function adminListReports(params: { status?: ReportStatus; category?: ReportCategory; page: number; pageSize: number }) {
  const where = { status: params.status, category: params.category };
  const [rows, total] = await Promise.all([
    prisma.gBVReport.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (params.page - 1) * params.pageSize, take: params.pageSize }),
    prisma.gBVReport.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id,
      referenceCode: r.referenceCode,
      category: r.category,
      status: r.status,
      isAnonymous: r.isAnonymous,
      channel: r.channel,
      // Region is deliberately NOT listed per report: survivors are told it is used for anonymous statistics
      // (security audit F5). It remains in the reason-gated, audited view and in suppressed regional counts.
      hasDescription: !!r.descriptionEnc,
      wantsFollowUp: r.wantsFollowUp,
      createdAt: r.createdAt,
    })),
    total,
  };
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
