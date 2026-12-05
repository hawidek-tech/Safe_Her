import { prisma } from '../db/prisma.js';
import { purgeExpiredAudio } from '../services/audio.service.js';
import { purgeExpiredReports } from '../services/reports.service.js';
import { purgeExpiredReceipts } from '../services/idempotency.service.js';
import { expireOffersJob } from '../services/responder.service.js';
import { retentionState } from '../services/admin.service.js';

/**
 * Retention and housekeeping: purges expired audio, reports, idempotency receipts and sessions,
 * and expires stale responder offers. Run hourly by the long-running server, and by Vercel Cron
 * (api/cron/retention.js) on serverless hosts, where no timer survives between requests.
 * Throws on failure so the caller decides how to report it.
 */
export async function runRetention() {
  const [audio, reports, receipts] = await Promise.all([purgeExpiredAudio(), purgeExpiredReports(), purgeExpiredReceipts()]);
  const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86400_000) } } });
  await expireOffersJob();
  retentionState.lastRun = new Date();
  const result = { audio, reports, receipts, sessions: sessions.count };
  if (audio || reports || receipts || sessions.count) {
    console.log(`[retention] purged audio=${audio} reports=${reports} receipts=${receipts} sessions=${sessions.count}`);
  }
  return result;
}

/** Fire-and-forget variant for the server's interval timer: logs failures instead of throwing. */
export async function retentionJob() {
  try {
    await runRetention();
  } catch (e) {
    console.error('[retention] failed:', e instanceof Error ? e.message : e);
  }
}
