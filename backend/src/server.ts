import http from 'node:http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { initRealtime } from './realtime/socket.js';
import { prisma } from './db/prisma.js';
import { purgeExpiredAudio } from './services/audio.service.js';
import { purgeExpiredReports } from './services/reports.service.js';
import { purgeExpiredReceipts } from './services/idempotency.service.js';
import { expireOffersJob } from './services/responder.service.js';
import { retentionState } from './services/admin.service.js';
import { notificationProviders } from './services/notification.service.js';
import { assistantInfo } from './services/assistant/index.js';

const app = createApp();
const server = http.createServer(app);
initRealtime(server);

async function retentionJob() {
  try {
    const [audio, reports, receipts] = await Promise.all([purgeExpiredAudio(), purgeExpiredReports(), purgeExpiredReceipts()]);
    const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86400_000) } } });
    await expireOffersJob();
    retentionState.lastRun = new Date();
    if (audio || reports || receipts || sessions.count) {
      console.log(`[retention] purged audio=${audio} reports=${reports} receipts=${receipts} sessions=${sessions.count}`);
    }
  } catch (e) {
    console.error('[retention] failed:', e instanceof Error ? e.message : e);
  }
}

/** Startup readiness report. Optional integrations never block startup; they report their mode. */
async function startupChecks() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('[startup] database: connected');
  } catch (e) {
    console.error('[startup] database: UNREACHABLE — check DATABASE_URL and that MySQL is running.', e instanceof Error ? e.message : '');
    process.exit(1);
  }
  const p = notificationProviders();
  const mode = (x: { simulated: boolean; provider: string }) => (x.simulated ? 'SIMULATED' : `live (${x.provider}, untested until a delivery succeeds)`);
  console.log(`[startup] mode: ${env.APP_MODE.toUpperCase()}${env.APP_MODE === 'demo' ? ' — fictional data, simulated channels' : ''}`);
  console.log(`[startup] sms: ${mode(p.SMS)} · push: ${mode(p.PUSH)} · voice: ${mode(p.VOICE)} · ivr: SIMULATED · ussd/sms gateway: awaiting provider callbacks`);
  console.log(`[startup] assistant: ${assistantInfo().provider} · simulator: ${env.ENABLE_SIMULATOR ? 'enabled' : 'disabled'}`);
  if (env.APP_MODE === 'production' && (p.SMS.simulated || p.PUSH.simulated)) {
    console.warn('[startup] WARNING: production mode with simulated messaging — alerts will NOT reach contacts. Configure providers.');
  }
  // Security audit F8: flag deployment settings that would expose session cookies or survivor traffic.
  if (env.NODE_ENV === 'production' || env.APP_MODE === 'production') {
    if (!env.COOKIE_SECURE) console.warn('[startup] WARNING: COOKIE_SECURE is off — session cookies could be sent over plain HTTP. Set COOKIE_SECURE=true behind HTTPS.');
    for (const [k, v] of [['FRONTEND_ORIGIN', env.FRONTEND_ORIGIN], ['PUBLIC_APP_URL', env.PUBLIC_APP_URL]] as const) {
      if (!v.startsWith('https://')) console.warn(`[startup] WARNING: ${k} is not https:// — location links and cookies need HTTPS in production.`);
    }
    if (env.APP_MODE === 'demo') console.warn('[startup] NOTE: demo mode on a production server — fictional data, simulated channels and the simulator are enabled; do not use for real survivors.');
  }
}

startupChecks().then(() =>
  server.listen(env.PORT, () => {
    console.log(`SafeHer API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    retentionJob();
    setInterval(retentionJob, 60 * 60_000).unref();
  }),
);

const shutdown = async () => {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
