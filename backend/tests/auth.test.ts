import { describe, expect, it } from 'vitest';
import { Client, as, newSurvivor, getApp } from './helpers.js';
import request from 'supertest';
import { prisma } from '../src/db/prisma.js';

describe('authentication', () => {
  it('registers a user, hashes the password and records consent', async () => {
    const c = await newSurvivor({ phone: '0912345678' });
    const me = await c.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.role).toBe('SURVIVOR');
    expect(me.body.data.user.phoneMasked).toMatch(/^\+251 ••• 678$/);
    const row = await prisma.user.findUniqueOrThrow({ where: { email: c.email } });
    expect(row.passwordHash).not.toContain('CorrectHorse42');
    expect(row.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(row.phoneEnc).not.toContain('912345678'); // phone encrypted at rest
    expect(await prisma.consentRecord.count({ where: { userId: row.id, type: 'TERMS_PRIVACY' } })).toBe(1);
  });

  it('rejects weak passwords and missing consent with field errors', async () => {
    const c = await new Client().init();
    const res = await c.post('/api/auth/register', { email: 'x@example.com', password: 'short', displayName: 'X' });
    expect(res.status).toBe(400);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toContain('password');
    expect(paths).toContain('acceptTerms');
  });

  it('password length: 5 characters rejected; 6 and longer accepted (letters + number still required)', async () => {
    const c = await new Client().init();
    const base = { displayName: 'Len', acceptTerms: true };
    const five = await c.post('/api/auth/register', { ...base, email: `len5-${Date.now()}@example.com`, password: 'abc12' });
    expect(five.status).toBe(400);
    expect(JSON.stringify(five.body)).toMatch(/at least 6 characters/);
    expect((await c.post('/api/auth/register', { ...base, email: `len6-${Date.now()}@example.com`, password: 'abc123' })).status).toBe(201);
    const c2 = await new Client().init();
    expect((await c2.post('/api/auth/register', { ...base, email: `len12-${Date.now()}@example.com`, password: 'abcdef123456' })).status).toBe(201);
    // Other rules unchanged: 6 letters without a number is still rejected
    const c3 = await new Client().init();
    expect((await c3.post('/api/auth/register', { ...base, email: `nonum-${Date.now()}@example.com`, password: 'abcdef' })).status).toBe(400);
  });

  it('rejects duplicate emails', async () => {
    const c = await new Client().init();
    const res = await c.post('/api/auth/register', {
      email: 'demo@safeher.demo', password: 'CorrectHorse42', displayName: 'Dup', acceptTerms: true,
    });
    expect(res.status).toBe(409);
  });

  it('returns the same error for unknown email and wrong password', async () => {
    const c = await new Client().init();
    const a = await c.post('/api/auth/login', { email: 'nobody@example.com', password: 'whatever123' });
    const b = await c.post('/api/auth/login', { email: 'demo@safeher.demo', password: 'wrongpass123' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it('logout revokes the server-side session (old cookie stops working)', async () => {
    const c = await as('survivor');
    expect((await c.get('/api/auth/me')).status).toBe(200);
    expect((await c.post('/api/auth/logout')).status).toBe(200);
    expect((await c.get('/api/auth/me')).status).toBe(401);
  });

  it('protected routes require a session', async () => {
    const res = await request(getApp()).get('/api/contacts');
    expect(res.status).toBe(401);
  });

  it('state-changing requests without a CSRF token are rejected', async () => {
    const c = await as('survivor');
    const res = await c.agent.post('/api/contacts').send({ name: 'A', phone: '0911000222', channels: ['SMS'] });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF');
  });

  it('enforces role permissions', async () => {
    const survivor = await as('survivor');
    expect((await survivor.get('/api/admin/overview')).status).toBe(403);
    expect((await survivor.get('/api/org/referrals')).status).toBe(403);
    const org = await as('org');
    expect((await org.get('/api/admin/overview')).status).toBe(403);
    expect((await org.get('/api/contacts')).status).toBe(403);
    const admin = await as('admin');
    expect((await admin.get('/api/admin/overview')).status).toBe(200);
    // Admins are not survivors: they cannot read survivor-only endpoints.
    expect((await admin.get('/api/reports')).status).toBe(403);
  });

  it('deactivated users are signed out immediately', async () => {
    const victim = await newSurvivor();
    const admin = await as('admin');
    const res = await admin.patch(`/api/admin/users/${victim.userId}/active`, { isActive: false, reason: 'Test deactivation' });
    expect(res.status).toBe(200);
    expect((await victim.get('/api/auth/me')).status).toBe(401);
  });
});
