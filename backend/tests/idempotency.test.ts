import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Client, newSurvivor } from './helpers.js';
import { prisma } from '../src/db/prisma.js';
import { once } from '../src/services/idempotency.service.js';

const key = () => crypto.randomBytes(24).toString('base64url');
const count = (region: string) => prisma.gBVReport.count({ where: { region } });

describe('duplicate-submission protection (Idempotency-Key)', () => {
  it('public anonymous: a retry after a lost response returns the SAME code and one-time key, one report only', async () => {
    const pub = await new Client().init();
    const k = key();
    const region = `idem-${k.slice(0, 8)}`;
    const body = { category: 'DIGITAL_VIOLENCE', region, consent: true };
    const first = await pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).set('Idempotency-Key', k).send(body);
    const retry = await pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).set('Idempotency-Key', k).send(body);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.body.data.referenceCode).toBe(first.body.data.referenceCode);
    expect(retry.body.data.accessKey).toBe(first.body.data.accessKey);
    expect(await count(region)).toBe(1);
    // The replayed key really works.
    const look = await pub.post('/api/public/reports/lookup', { referenceCode: first.body.data.referenceCode, accessKey: retry.body.data.accessKey });
    expect(look.body.data.status).toBe('RECEIVED');
  });

  it('survivor: 5 concurrent submissions with one key create exactly one report', async () => {
    const c = await newSurvivor();
    const k = key();
    const region = `conc-${k.slice(0, 8)}`;
    const res = await Promise.all(
      Array.from({ length: 5 }, () =>
        c.agent.post('/api/reports').set('x-csrf-token', c.csrf).set('Idempotency-Key', k).send({ category: 'FORCED_CHILD_MARRIAGE', region, consent: true })),
    );
    expect(res.every((r) => r.status === 201)).toBe(true);
    expect(new Set(res.map((r) => r.body.data.referenceCode)).size).toBe(1);
    expect(await count(region)).toBe(1);
  });

  it('different keys are different submissions; no key keeps the old behaviour', async () => {
    const c = await newSurvivor();
    const region = `diff-${key().slice(0, 8)}`;
    for (const k of [key(), key()]) {
      await c.agent.post('/api/reports').set('x-csrf-token', c.csrf).set('Idempotency-Key', k).send({ category: 'HARASSMENT', region, consent: true });
    }
    await c.post('/api/reports', { category: 'HARASSMENT', region, consent: true });
    expect(await count(region)).toBe(3);
  });

  it('rejects a malformed key without creating a report', async () => {
    const pub = await new Client().init();
    const region = `bad-${key().slice(0, 8)}`;
    const r = await pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).set('Idempotency-Key', 'short').send({ category: 'OTHER', region, consent: true });
    expect(r.status).toBe(400);
    expect(await count(region)).toBe(0);
  });

  it('a failed attempt is not cached, so the same key can be retried', async () => {
    const k = key();
    await expect(once('t', k, async () => { throw new Error('db down'); })).rejects.toThrow('db down');
    const ok = await once('t', k, async () => 'created');
    expect(ok).toEqual({ value: 'created', replayed: false });
  });
});

// ---------------- Persistent receipts (security audit P1) ----------------
import { vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

/** A brand-new module graph = what a restarted process or a second API instance sees (no shared memory). */
async function freshInstance(): Promise<Express> {
  vi.resetModules();
  const { createApp } = await import('../src/app.js');
  return createApp();
}
async function publicClient(app: Express) {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/auth/csrf')).body.data.csrfToken as string;
  return (body: object, k: string) => agent.post('/api/public/reports').set('x-csrf-token', csrf).set('Idempotency-Key', k).send(body);
}

describe('persistent duplicate prevention (SubmissionReceipt table)', () => {
  it('survives a server restart: the retry on a NEW process returns the original code and key, one report', async () => {
    const k = key();
    const region = `restart-${k.slice(0, 8)}`;
    const first = await (await publicClient(await freshInstance()))({ category: 'OTHER', region, consent: true }, k);
    expect(first.status).toBe(201);
    // "Restart": a completely new module graph and app — nothing carried over in memory.
    const retry = await (await publicClient(await freshInstance()))({ category: 'OTHER', region, consent: true }, k);
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.body.data).toEqual(first.body.data);
    expect(await count(region)).toBe(1);
  });

  it('two API instances, 6 concurrent requests with one key → exactly one report, same result for all', async () => {
    const [a, b] = [await publicClient(await freshInstance()), await publicClient(await freshInstance())];
    const k = key();
    const region = `multi-${k.slice(0, 8)}`;
    const body = { category: 'DIGITAL_VIOLENCE', region, consent: true };
    const res = await Promise.all([a, b, a, b, a, b].map((send) => send(body, k)));
    expect(res.map((r) => r.status)).toEqual([201, 201, 201, 201, 201, 201]);
    expect(new Set(res.map((r) => r.body.data.referenceCode)).size).toBe(1);
    expect(new Set(res.map((r) => r.body.data.accessKey)).size).toBe(1);
    expect(await count(region)).toBe(1);
  });

  it('stores no raw key, reference or access key in the database (ciphertext only, no link to the report)', async () => {
    const pub = await new Client().init();
    const k = key();
    const res = await pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).set('Idempotency-Key', k).send({ category: 'OTHER', consent: true });
    const rows = await prisma.$queryRawUnsafe<{ keyHash: string; responseEnc: string }[]>('SELECT keyHash, responseEnc FROM SubmissionReceipt');
    const dump = JSON.stringify(rows);
    for (const secret of [k, res.body.data.accessKey, res.body.data.referenceCode]) expect(dump).not.toContain(secret);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.keyHash) && r.responseEnc)).toBe(true);
  });

  it('expired receipts are never replayed and are purged', async () => {
    const { purgeExpiredReceipts } = await import('../src/services/idempotency.service.js');
    const pub = await new Client().init();
    const k = key();
    const region = `exp-${k.slice(0, 8)}`;
    const send = () => pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).set('Idempotency-Key', k).send({ category: 'OTHER', region, consent: true });
    const first = await send();
    await prisma.submissionReceipt.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const later = await send();
    expect(later.status).toBe(201);
    expect(later.headers['idempotent-replayed']).toBeUndefined(); // the expired receipt (and its access key) is not returned
    expect(later.body.data.accessKey).not.toBe(first.body.data.accessKey);
    await prisma.submissionReceipt.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await purgeExpiredReceipts()).toBeGreaterThan(0);
    expect(await prisma.submissionReceipt.count({ where: { expiresAt: { lte: new Date() } } })).toBe(0);
  });

  it('a failed creation rolls back the claim (no orphan receipt, no report), so the same key works afterwards', async () => {
    const { once } = await import('../src/services/idempotency.service.js');
    const k = key();
    const before = await prisma.submissionReceipt.count();
    await expect(once('test-scope', k, async () => { throw new Error('simulated failure'); })).rejects.toThrow('simulated failure');
    expect(await prisma.submissionReceipt.count()).toBe(before);
    expect(await once('test-scope', k, async () => ({ ok: 1 }))).toEqual({ value: { ok: 1 }, replayed: false });
    expect(await once('test-scope', k, async () => ({ ok: 2 }))).toEqual({ value: { ok: 1 }, replayed: true });
  });

  it('never logs keys or access keys (including the concurrent-conflict path)', async () => {
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { logs.push(a.map(String).join(' ')); });
    const pub = await new Client().init();
    const k = key();
    const res = await Promise.all(Array.from({ length: 4 }, () =>
      pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).set('Idempotency-Key', k).send({ category: 'OTHER', consent: true })));
    spy.mockRestore();
    const all = logs.join('\n');
    expect(all).not.toContain(k);
    expect(all).not.toContain(res[0].body.data.accessKey);
  });
});
