import type { ConsentType, Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';

/** Version identifiers for consent texts shown in the UI (frontend i18n keys mirror these). */
export const CONSENT_VERSIONS: Record<ConsentType, string> = {
  TERMS_PRIVACY: '2026-12-v1',
  LOCATION_SHARING: '2026-12-v1',
  AUDIO_RECORDING: '2026-12-v1',
  VOICE_ACTIVATION: '2026-12-v1',
  REPORT_SUBMISSION: '2026-12-v1',
  REFERRAL_SHARE: '2026-12-v1',
  RESPONDER_ASSIST: '2026-12-v1',
};

type Tx = Prisma.TransactionClient | typeof prisma;

export async function recordConsent(
  userId: string,
  type: ConsentType,
  granted: boolean,
  opts: { subjectId?: string; details?: Prisma.InputJsonValue; tx?: Tx } = {},
) {
  const db = opts.tx ?? prisma;
  // Revoking: mark earlier grants of the same type (and subject) as revoked.
  if (!granted) {
    await db.consentRecord.updateMany({
      where: { userId, type, granted: true, revokedAt: null, ...(opts.subjectId ? { subjectId: opts.subjectId } : {}) },
      data: { revokedAt: new Date() },
    });
  }
  return db.consentRecord.create({
    data: {
      userId,
      type,
      granted,
      textVersion: CONSENT_VERSIONS[type],
      subjectId: opts.subjectId,
      details: opts.details,
    },
  });
}

export async function hasActiveConsent(userId: string, type: ConsentType): Promise<boolean> {
  const latest = await prisma.consentRecord.findFirst({
    where: { userId, type, subjectId: null },
    orderBy: { createdAt: 'desc' },
  });
  return !!latest && latest.granted && !latest.revokedAt;
}

export async function listConsents(userId: string) {
  const rows = await prisma.consentRecord.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    granted: r.granted,
    textVersion: r.textVersion,
    subjectId: r.subjectId,
    createdAt: r.createdAt,
    revokedAt: r.revokedAt,
  }));
}
