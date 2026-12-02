import http from 'node:http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { initRealtime } from './realtime/socket.js';
import { prisma } from './db/prisma.js';
import { purgeExpiredAudio } from './services/audio.service.js';
import { purgeExpiredReports } from './services/reports.service.js';

const app = createApp();
const server = http.createServer(app);
initRealtime(server);

async function retentionJob() {
  try {
    const [audio, reports] = await Promise.all([purgeExpiredAudio(), purgeExpiredReports()]);
    const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86400_000) } } });
    if (audio || reports || sessions.count) {
      console.log(`[retention] purged audio=${audio} reports=${reports} sessions=${sessions.count}`);
    }
  } catch (e) {
    console.error('[retention] failed:', e instanceof Error ? e.message : e);
  }
}

server.listen(env.PORT, () => {
  console.log(`SafeHer API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  retentionJob();
  setInterval(retentionJob, 60 * 60_000).unref();
});

const shutdown = async () => {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
