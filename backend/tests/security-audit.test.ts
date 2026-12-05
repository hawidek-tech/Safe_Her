/**
 * Security audit 2026-12-05 — regression tests for confirmed findings.
 * Each test was first run against the unfixed code and failed (see docs/audit/SECURITY_AUDIT_2026-12-05.md).
 * All data is fictional.
 */
import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { Client, as, getApp, newSurvivor } from './helpers.js';
import { prisma } from '../src/db/prisma.js';
import { rateKey } from '../src/middleware/security.js';

const fakeReq = (cookie?: string, ip = '203.0.113.7') =>
  ({ cookies: cookie ? { sh_session: cookie } : {}, ip }) as unknown as Request;

describe('F1 rate limiting cannot be bypassed with forged session cookies', () => {
  it('random sh_session values from one IP share the IP bucket', () => {
    const a = rateKey(fakeReq('forged-1'));
    const b = rateKey(fakeReq('forged-2'));
    expect(a).toBe(b);
    expect(a).toBe(rateKey(fakeReq()));
  });

  it('a genuine signed session still gets its own bucket (carrier-grade NAT protection kept)', async () => {
    const c = await new Client().init();
    const res = await c.post('/api/auth/login', { email: 'demo@safeher.demo', password: 'SafeHerDemo2026' });
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((x) => x.startsWith('sh_session='))!;
    const token = cookie.split(';')[0].slice('sh_session='.length);
    expect(rateKey(fakeReq(token))).toMatch(/^s:/);
  });
});

describe('F2 referral consent preview shows everything the organisation will receive', () => {
  it('attached report: description, region and incident period are disclosed before consent', async () => {
    const c = await newSurvivor();
    const r = await c.post('/api/reports', { category: 'HARASSMENT', description: 'Fictional details', region: 'Fictional Region', incidentPeriod: 'this_week', consent: true });
    const org = await prisma.supportOrganization.findFirstOrThrow({ where: { name: { contains: 'Tesfa' } } });
    const p = await c.post('/api/referrals/preview', { organizationId: org.id, reportId: r.body.data.id, shareDisplayName: false, sharePhone: false, preferredContact: 'PLATFORM' });
    expect(p.status).toBe(200);
    expect(p.body.data.fields.report).toMatchObject({ description: 'Fictional details', region: 'Fictional Region', incidentPeriod: 'this_week' });
    // "location" must not be promised as never shared while a typed region is shared.
    expect(p.body.data.neverShared).not.toContain('location');

    // What the organisation receives is exactly what was previewed.
    const created = await c.post('/api/referrals', { organizationId: org.id, reportId: r.body.data.id, shareDisplayName: false, sharePhone: false, preferredContact: 'PLATFORM', consent: true });
    const staff = await as('org');
    const seen = await staff.get(`/api/org/referrals/${created.body.data.id}`);
    const shared = seen.body.data.shared.report;
    for (const k of ['description', 'region', 'incidentPeriod', 'category', 'referenceCode'] as const) {
      expect(shared[k]).toEqual(p.body.data.fields.report[k]);
    }
  });
});

describe('F5 admin report list honours "region is used only for anonymous statistics"', () => {
  it('per-report metadata list does not expose the free-text region', async () => {
    const c = await newSurvivor();
    const r = await c.post('/api/reports', { category: 'OTHER', region: 'Fictional-Village-F5', consent: true });
    const admin = await as('admin');
    const list = await admin.get('/api/admin/reports?pageSize=100');
    const item = list.body.data.items.find((x: { id: string }) => x.id === r.body.data.id);
    expect(item).toBeDefined();
    expect(item).not.toHaveProperty('region');
    expect(JSON.stringify(list.body)).not.toContain('Fictional-Village-F5');
  });
});

describe('F6 oversized request bodies', () => {
  it('get 413 (not a 500 server error)', async () => {
    const pub = await new Client().init();
    const res = await pub.agent.post('/api/public/reports').set('x-csrf-token', pub.csrf).send({ category: 'OTHER', consent: true, description: 'x'.repeat(200_000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('F4/F7 logs never contain location-link secrets or Prisma query arguments', () => {
  it('redacts /track/<token> from logged paths', async () => {
    const { redactPath } = await import('../src/middleware/error.js');
    expect(redactPath('/api/track/abcDEF123secret')).toBe('/api/track/[redacted]');
    expect(redactPath('/track/abc?x=1')).toBe('/track/[redacted]');
    expect(redactPath('/api/reports')).toBe('/api/reports');
  });
});

describe('access control matrix (regression)', () => {
  it('cross-role and cross-user access is refused', async () => {
    const a = await newSurvivor();
    const b = await newSurvivor();
    const rep = await a.post('/api/reports', { category: 'OTHER', description: 'A only', consent: true });
    const id = rep.body.data.id;
    expect((await b.get(`/api/reports/${id}`)).status).toBe(404);
    expect((await b.delete(`/api/reports/${id}`)).status).toBe(404);
    const org = await as('org');
    const responder = await new Client().init().then((x) => x.login('volunteer@safeher.demo', 'SafeHerResp2026'));
    for (const c of [org, responder]) {
      expect((await c.get(`/api/reports/${id}`)).status).toBe(403);
      expect((await c.get('/api/admin/reports')).status).toBe(403);
      expect((await c.get('/api/emergencies')).status).toBe(403);
    }
    expect((await a.get('/api/admin/reports')).status).toBe(403);
    expect((await a.get('/api/org/referrals')).status).toBe(403);
    expect((await a.get('/api/responder/assignments')).status).toBe(403);
    const anon = await new Client().init();
    expect((await anon.get('/api/reports')).status).toBe(401);
    expect((await anon.get('/api/admin/audit-logs')).status).toBe(401);
    // Report content never appears for the owner's own anonymous list either.
    expect(JSON.stringify((await b.get('/api/reports')).body)).not.toContain('A only');
  });

  it('mass assignment: client-supplied userId/status/isAnonymous are ignored', async () => {
    const a = await newSurvivor();
    const b = await newSurvivor();
    const bId = (await b.get('/api/auth/me')).body.data.user.id;
    const r = await a.post('/api/reports', { category: 'OTHER', consent: true, userId: bId, status: 'CLOSED', id: '00000000-0000-0000-0000-000000000000' });
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { referenceCode: r.body.data.referenceCode } });
    expect(row.userId).not.toBe(bId);
    expect(row.status).toBe('RECEIVED');
  });

  it('SQL-injection-shaped input is treated as data', async () => {
    const pub = await new Client().init();
    const res = await pub.post('/api/public/reports/lookup', { referenceCode: "SH-AAAA-AAAA' OR '1'='1", accessKey: "x' OR 1=1 --" });
    expect([400, 404]).toContain(res.status);
    const err = await pub.post('/api/public/reports', { category: "OTHER'; DROP TABLE GBVReport; --", consent: true });
    expect(err.status).toBe(400);
    expect(await prisma.gBVReport.count()).toBeGreaterThan(0);
  });

  it('errors never reveal stack traces, SQL or secrets', async () => {
    const app = (await import('supertest')).default(getApp());
    const bad = await app.post('/api/auth/login').set('content-type', 'application/json').send('{"email": broken');
    expect(bad.status).toBeGreaterThanOrEqual(400);
    const text = JSON.stringify(bad.body);
    expect(text).not.toMatch(/stack|prisma|SELECT|at \w+ \(|JWT_SECRET|DATA_ENCRYPTION_KEY/i);
  });
});

describe('P2 account deletion policy (Option B: reports and audit history are kept)', () => {
  it('deleting an account keeps submitted report content (unlinked) and existing audit entries', async () => {
    const c = await newSurvivor();
    const rep = await c.post('/api/reports', { category: 'OTHER', description: 'Fictional kept text', region: 'Fictional-P2', incidentPeriod: 'earlier', consent: true });
    const admin = await as('admin');
    await admin.post(`/api/admin/reports/${rep.body.data.id}/view`, { reason: 'Fictional audit-trail test' });
    const auditBefore = await prisma.adminAuditLog.count({ where: { targetId: rep.body.data.id } });
    expect(auditBefore).toBeGreaterThan(0);

    expect((await c.post('/api/auth/delete-account', { password: 'CorrectHorse42', confirm: 'DELETE' })).status).toBe(200);

    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { id: rep.body.data.id } });
    expect(row.userId).toBeNull();
    expect(row.descriptionEnc).not.toBeNull();
    expect(row).toMatchObject({ region: 'Fictional-P2', incidentPeriod: 'earlier' });
    expect(await prisma.adminAuditLog.count({ where: { targetId: rep.body.data.id } })).toBe(auditBefore);
    // Still reachable only through the reason-gated, audited admin path — as the corrected wording says.
    const view = await admin.post(`/api/admin/reports/${rep.body.data.id}/view`, { reason: 'Fictional second view' });
    expect(view.body.data.description).toBe('Fictional kept text');
  });
});
