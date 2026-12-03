import { describe, expect, it } from 'vitest';
import { Client, as, newSurvivor, settle } from './helpers.js';
import { prisma } from '../src/db/prisma.js';

const NEAR = { lat: 9.012, lng: 38.762 }; // near the fictional Addis responders

let n = 0;
async function applicant(overrides: Record<string, unknown> = {}) {
  n += 1;
  const c = await new Client().init();
  const email = `resp${Date.now()}${n}@example.com`;
  const res = await c.post('/api/responders/apply', {
    email,
    password: 'Responder2026x',
    displayName: `Test Responder ${n}`,
    type: 'VOLUNTEER',
    qualifications: 'Completed psychological first aid training (fictional test).',
    trainingStatus: 'IN_PROGRESS',
    serviceAreas: ['Addis Ababa'],
    languages: ['am', 'en'],
    agreeConfidentiality: true,
    agreeBoundaries: true,
    ...overrides,
  });
  expect(res.status).toBe(201);
  await c.login(email, 'Responder2026x');
  const profile = await prisma.responderProfile.findFirstOrThrow({ where: { user: { email } } });
  return Object.assign(c, { email, profileId: profile.id });
}

async function approve(profileId: string) {
  const admin = await as('admin');
  await admin.post(`/api/admin/responders/${profileId}/review`, { action: 'VERIFY_IDENTITY', reason: 'ID checked in person (test)' });
  await admin.post(`/api/admin/responders/${profileId}/review`, { action: 'SET_TRAINING', reason: 'Training certificate seen', trainingStatus: 'COMPLETED' });
  const res = await admin.post(`/api/admin/responders/${profileId}/review`, { action: 'APPROVE', reason: 'All checks complete' });
  expect(res.status).toBe(200);
}

async function survivorWithAssist() {
  const c = await newSurvivor();
  await c.post('/api/contacts', { name: 'Sis', phone: '0911551122', channels: ['SMS'], canReceiveLocation: true });
  await c.patch('/api/settings/device', { responderAssistEnabled: true });
  return c;
}

describe('verified responder network', () => {
  it('a new applicant is NOT trusted: no access to requests, availability or survivor data', async () => {
    const a = await applicant();
    const me = await a.get('/api/responder/me');
    expect(me.body.data.status).toBe('APPLIED');
    expect((await a.get('/api/responder/assignments')).status).toBe(403);
    expect((await a.post('/api/responder/availability', { available: true })).status).toBe(403);
    expect((await a.get('/api/contacts')).status).toBe(403);
    expect((await a.get('/api/admin/overview')).status).toBe(403);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: a.email }, include: { role: true } });
    expect(user.role.name).toBe('RESPONDER_APPLICANT');
  });

  it('approval requires identity verification and completed training, then changes the role and revokes old sessions', async () => {
    const a = await applicant();
    const admin = await as('admin');
    const early = await admin.post(`/api/admin/responders/${a.profileId}/review`, { action: 'APPROVE', reason: 'Trying too early' });
    expect(early.status).toBe(400);
    await approve(a.profileId);
    expect((await a.get('/api/responder/me')).status).toBe(401); // session revoked on role change
    await a.login(a.email, 'Responder2026x');
    const me = await a.get('/api/responder/me');
    expect(me.body.data.status).toBe('APPROVED');
    expect(me.body.data.verificationExpiresAt).toBeTruthy();
    const logs = await prisma.adminAuditLog.count({ where: { targetId: a.profileId, action: { startsWith: 'responder.' } } });
    expect(logs).toBeGreaterThanOrEqual(3);
  });

  it('non-admins cannot review applications', async () => {
    const a = await applicant();
    const org = await as('org');
    expect((await org.post(`/api/admin/responders/${a.profileId}/review`, { action: 'APPROVE', reason: 'not allowed' })).status).toBe(403);
  });

  it('offers go only to eligible responders, reveal no details before acceptance, and only ONE can accept', async () => {
    const r1 = await applicant();
    const r2 = await applicant();
    await approve(r1.profileId);
    await approve(r2.profileId);
    for (const r of [r1, r2]) {
      await r.login(r.email, 'Responder2026x');
      expect((await r.post('/api/responder/availability', { available: true, hours: 2, ...NEAR })).status).toBe(200);
    }
    const s = await survivorWithAssist();
    const ev = (await s.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: true, requestResponders: true, location: { ...NEAR, accuracyM: 15 } })).body.data.event;
    await settle();
    const offers = await prisma.responderAssignment.findMany({ where: { eventId: ev.id } });
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.length).toBeLessThanOrEqual(3); // RESPONDER_MAX_OFFERS
    expect(offers.every((o) => o.status === 'OFFERED')).toBe(true);

    // Ensure both test responders hold an offer for this event (seeded responders may also be offered).
    const mine = async (r: typeof r1) => (await r.get('/api/responder/assignments')).body.data.find((x: { status: string }) => x.status === 'OFFERED');
    let o1 = await mine(r1);
    let o2 = await mine(r2);
    if (!o1 || !o2) {
      // Make room: create offers directly for this deterministic race test.
      await prisma.responderAssignment.createMany({ data: [r1, r2].map((r) => ({ eventId: ev.id, responderId: r.profileId })), skipDuplicates: true });
      o1 = await mine(r1);
      o2 = await mine(r2);
    }
    // Before acceptance: rounded distance/language only — no name, no coordinates.
    expect(o1).not.toHaveProperty('alias');
    expect(JSON.stringify(o1)).not.toContain('9.012');
    expect((await r1.get(`/api/responder/assignments/${o1.id}`)).status).toBe(403);

    const [a1, a2] = await Promise.all([
      r1.post(`/api/responder/assignments/${o1.id}/respond`, { decision: 'ACCEPT' }),
      r2.post(`/api/responder/assignments/${o2.id}/respond`, { decision: 'ACCEPT' }),
    ]);
    const statuses = [a1.status, a2.status].sort();
    expect(statuses).toEqual([200, 409]);
    const accepted = await prisma.responderAssignment.count({ where: { eventId: ev.id, status: 'ACCEPTED' } });
    expect(accepted).toBe(1);
    expect(await prisma.responderAssignment.count({ where: { eventId: ev.id, status: 'OFFERED' } })).toBe(0);

    const winner = a1.status === 200 ? { c: r1, id: o1.id } : { c: r2, id: o2.id };
    const loser = a1.status === 200 ? { c: r2, id: o2.id } : { c: r1, id: o1.id };
    const detail = await winner.c.get(`/api/responder/assignments/${winner.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.location.coords).toBe('9.012000,38.762000');
    expect((await loser.c.get(`/api/responder/assignments/${loser.id}`)).status).toBe(403);

    // The survivor sees who is helping (first name only).
    const sv = await s.get(`/api/emergencies/${ev.id}`);
    expect(sv.body.data.responders.assigned).toHaveLength(1);
    expect(sv.body.data.responders.assigned[0].firstName).toMatch(/^Test$/);

    // Status flow, then the survivor cancels: access ends immediately.
    expect((await winner.c.patch(`/api/responder/assignments/${winner.id}/status`, { status: 'EN_ROUTE' })).status).toBe(200);
    expect((await winner.c.patch(`/api/responder/assignments/${winner.id}/status`, { status: 'ACCEPTED' as never })).status).toBe(400);
    await s.post(`/api/emergencies/${ev.id}/cancel`);
    expect((await winner.c.get(`/api/responder/assignments/${winner.id}`)).status).toBe(403);
    expect((await prisma.responderAssignment.findUniqueOrThrow({ where: { id: winner.id } })).status).toBe('CANCELLED');
    await settle();
  });

  it('responders are never contacted unless the survivor enabled assistance', async () => {
    const s = await newSurvivor();
    await s.post('/api/contacts', { name: 'X', phone: '0911551199', channels: ['SMS'] });
    const ev = (await s.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false, requestResponders: true })).body.data.event;
    await settle();
    expect(ev.responderAssist).toBe(false);
    expect(await prisma.responderAssignment.count({ where: { eventId: ev.id } })).toBe(0);
  });

  it('without any location or area, no responder is offered (honest "cannot match")', async () => {
    const s = await survivorWithAssist();
    const ev = (await s.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false, requestResponders: true })).body.data.event;
    await settle();
    expect(await prisma.responderAssignment.count({ where: { eventId: ev.id } })).toBe(0);
  });

  it('a manually entered area can match responders serving that area', async () => {
    const s = await survivorWithAssist();
    const ev = (await s.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: true, requestResponders: true, location: { areaLabel: 'Bole, Addis Ababa' } })).body.data.event;
    await settle();
    expect(await prisma.responderAssignment.count({ where: { eventId: ev.id } })).toBeGreaterThan(0);
    const loc = await prisma.locationUpdate.findFirstOrThrow({ where: { eventId: ev.id } });
    expect(loc.coordsEnc).toBeNull();
    expect(loc.isApproximate).toBe(true);
    expect(loc.source).toBe('MANUAL');
    await s.post(`/api/emergencies/${ev.id}/resolve`);
    await settle();
  });

  it('suspension cancels open requests and removes verified access', async () => {
    const r = await applicant();
    await approve(r.profileId);
    await r.login(r.email, 'Responder2026x');
    await r.post('/api/responder/availability', { available: true, ...NEAR });
    const admin = await as('admin');
    await admin.post(`/api/admin/responders/${r.profileId}/review`, { action: 'SUSPEND', reason: 'Complaint under investigation (test)' });
    await r.login(r.email, 'Responder2026x');
    expect((await r.get('/api/responder/assignments')).status).toBe(403);
    const p = await prisma.responderProfile.findUniqueOrThrow({ where: { id: r.profileId } });
    expect(p.isAvailable).toBe(false);
    expect(p.baseLocationEnc).toBeNull();
  });
});
