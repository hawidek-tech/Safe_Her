// Vercel Cron target (schedule in vercel.json). Replaces the hourly retention timer of the
// long-running server: purges expired audio/reports/receipts/sessions and expires stale responder offers.
// Vercel sends `Authorization: Bearer <CRON_SECRET>`; any other caller is refused.
import { timingSafeEqual } from 'node:crypto';
import { runRetention } from '../../dist/src/jobs/retention.js';

function authorised(header) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16 || typeof header !== 'string') return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authorised(req.headers.authorization)) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED' } }));
  }
  try {
    const purged = await runRetention();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: true, data: { purged } }));
  } catch (e) {
    console.error('[retention] failed:', e instanceof Error ? e.message : e);
    res.statusCode = 500;
    res.end(JSON.stringify({ success: false, error: { code: 'RETENTION_FAILED' } }));
  }
}
