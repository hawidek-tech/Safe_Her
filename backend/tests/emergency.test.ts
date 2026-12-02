import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getApp, newSurvivor, settle } from './helpers.js';
import { prisma } from '../src/db/prisma.js';

async function survivorWithContacts() {
  const c = await newSurvivor();
  await c.post('/api/contacts', { name: 'Sister', phone: '0911223344', channels: ['SMS'], canReceiveLocation: true });
  await c.post('/api/contacts', { name: 'Friend', phone: '0911220000', channels: ['SMS'], canReceiveLocation: false });
  return c;
}

describe('emergency contacts', () => {
  it('creates, verifies, updates and deletes contacts (encrypted at rest)', async () => {
    const c = await newSurvivor();
    const created = await c.post('/api/contacts', { name: 'Mimi', phone: '0911555666', channels: ['SMS', 'SMS'], canReceiveLocation: false });
    expect(created.status).toBe(201);
    expect(created.body.data.phone).toBe('+251911555666');
    expect(created.body.data.channels).toEqual(['SMS']);
    const row = await prisma.emergencyContact.findUniqueOrThrow({ where: { id: created.body.data.id } });
    expect(row.nameEnc).not.toContain('Mimi');

    const start = await c.post(`/api/contacts/${created.body.data.id}/verify`);
    expect(start.body.data.simulated).toBe(true);
    const bad = await c.post(`/api/contacts/${created.body.data.id}/verify/confirm`, { code: '000000' });
    expect(bad.status).toBe(400);
    const good = await c.post(`/api/contacts/${created.body.data.id}/verify/confirm`, { code: start.body.data.simulatedCode });
    expect(good.body.data.verified).toBe(true);

    const upd = await c.patch(`/api/contacts/${created.body.data.id}`, { phone: '0911999888' });
    expect(upd.body.data.verified).toBe(false); // new number must be re-verified
    expect((await c.delete(`/api/contacts/${created.body.data.id}`)).status).toBe(200);
  });

  it('rejects invalid phone numbers and other users\' contacts', async () => {
    const a = await newSurvivor();
    expect((await a.post('/api/contacts', { name: 'X', phone: 'abc1234', channels: ['SMS'] })).status).toBe(400);
    const created = await a.post('/api/contacts', { name: 'Y', phone: '0911000333', channels: ['SMS'] });
    const b = await newSurvivor();
    expect((await b.patch(`/api/contacts/${created.body.data.id}`, { name: 'hijack' })).status).toBe(404);
    expect((await b.delete(`/api/contacts/${created.body.data.id}`)).status).toBe(404);
  });
});

describe('SOS workflow', () => {
  it('creates an event, attempts notifications and reports real per-attempt statuses', async () => {
    const c = await survivorWithContacts();
    const res = await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false });
    expect(res.status).toBe(201);
    expect(res.body.data.event.status).toBe('PROCESSING');
    expect(res.body.data.event.isSimulated).toBe(true);
    await settle();
    const ev = (await c.get(`/api/emergencies/${res.body.data.event.id}`)).body.data;
    const byName = Object.fromEntries(ev.notifications.map((n: { contactName: string; status: string }) => [n.contactName, n.status]));
    expect(byName.Sister).toBe('DELIVERED');
    expect(byName.Friend).toBe('FAILED'); // simulated carrier failure
    expect(ev.status).toBe('DELIVERED');
    expect(ev.lastLocation).toBeNull(); // nothing stored without consent
  });

  it('never marks DELIVERED from acceptance alone', async () => {
    const c = await survivorWithContacts();
    const res = await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false });
    await Promise.all([]);
    const rows = await prisma.notificationAttempt.findMany({ where: { eventId: res.body.data.event.id } });
    for (const r of rows) if (r.status === 'DELIVERED') expect(r.deliveredAt).not.toBeNull();
    await settle();
    const after = await prisma.notificationAttempt.findMany({ where: { eventId: res.body.data.event.id } });
    for (const r of after.filter((x) => x.status === 'DELIVERED')) expect(r.acceptedAt).not.toBeNull();
  });

  it('marks the event FAILED when the user has no contacts', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: true, location: { lat: 9, lng: 38 } });
    await settle();
    const ev = (await c.get(`/api/emergencies/${res.body.data.event.id}`)).body.data;
    expect(ev.status).toBe('FAILED');
    expect(ev.locationShared).toBe(false); // no contact allowed to receive location
  });

  it('shares location only with permission, via an expiring link that stops on cancel', async () => {
    const c = await survivorWithContacts();
    const res = await c.post('/api/emergencies', {
      trigger: 'BUTTON', shareLocation: true, location: { lat: 9.0108, lng: 38.7613, accuracyM: 20 },
    });
    const id = res.body.data.event.id;
    expect(res.body.data.trackingLinkIssued).toBe(true);
    const stored = await prisma.locationUpdate.findFirstOrThrow({ where: { eventId: id } });
    expect(stored.coordsEnc).not.toContain('9.0108'); // encrypted
    expect(await prisma.consentRecord.count({ where: { subjectId: id, type: 'LOCATION_SHARING', granted: true } })).toBe(1);

    await settle();
    // The link token only exists in the SMS. Recover it from the simulated message flow is not possible,
    // so verify the token is hashed and the public endpoint rejects guesses.
    const ev = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id } });
    expect(ev.shareTokenHash).toHaveLength(64);
    expect((await request(getApp()).get('/api/track/not-a-real-token-123456789')).status).toBe(404);

    expect((await c.post(`/api/emergencies/${id}/location`, { lat: 9.02, lng: 38.77 })).status).toBe(200);
    const cancelled = await c.post(`/api/emergencies/${id}/cancel`);
    expect(cancelled.body.data.status).toBe('CANCELLED');
    const after = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id } });
    expect(after.shareTokenHash).toBeNull();
    expect((await c.post(`/api/emergencies/${id}/location`, { lat: 9.03, lng: 38.78 })).status).toBe(400);
    await settle();
    // Cancellation follow-up goes only to contacts who were reached.
    const cancels = await prisma.notificationAttempt.findMany({ where: { eventId: id, purpose: 'CANCEL' } });
    expect(cancels.length).toBe(1);
  });

  it('tracking link works for contacts while active', async () => {
    const c = await survivorWithContacts();
    const res = await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: true, location: { lat: 8.5, lng: 39.2 } });
    const id = res.body.data.event.id;
    // Inject a known token to exercise the public endpoint (the real token is only sent by SMS).
    const { sha256 } = await import('../src/utils/crypto.js');
    const token = 'known-test-token-abcdefghijklmnop';
    await prisma.emergencyEvent.update({ where: { id }, data: { shareTokenHash: sha256(token) } });
    const pub = await request(getApp()).get(`/api/track/${token}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.location.lat).toBeCloseTo(8.5);
    expect(pub.body.data).not.toHaveProperty('email');
    await c.post(`/api/emergencies/${id}/resolve`);
    expect((await request(getApp()).get(`/api/track/${token}`)).status).toBe(404);
  });

  it('does not create duplicate alerts while one is active', async () => {
    const c = await survivorWithContacts();
    const a = await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false });
    const b = await c.post('/api/emergencies', { trigger: 'RAPID_PRESS', shareLocation: false });
    expect(b.status).toBe(200);
    expect(b.body.data.duplicate).toBe(true);
    expect(b.body.data.event.id).toBe(a.body.data.event.id);
    await settle();
  });

  it('other users cannot read or cancel an event', async () => {
    const a = await survivorWithContacts();
    const ev = await a.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false });
    const b = await newSurvivor();
    expect((await b.get(`/api/emergencies/${ev.body.data.event.id}`)).status).toBe(404);
    expect((await b.post(`/api/emergencies/${ev.body.data.event.id}/cancel`)).status).toBe(404);
    await settle();
  });
});

describe('audio evidence', () => {
  const webm = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(200, 1)]);

  it('requires separate consent, validates content and restricts access', async () => {
    const c = await survivorWithContacts();
    const ev = (await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false })).body.data.event;
    const up = () => c.agent.post(`/api/emergencies/${ev.id}/audio`).set('x-csrf-token', c.csrf);

    const noConsent = await up().attach('audio', webm, { filename: 'a.webm', contentType: 'audio/webm' });
    expect(noConsent.status).toBe(403);

    await c.patch('/api/settings/device', { audioRecordingAllowed: true });
    const fake = await up().attach('audio', Buffer.from('<html>not audio</html>'), { filename: 'a.webm', contentType: 'audio/webm' });
    expect(fake.status).toBe(400);

    const okRes = await up().attach('audio', webm, { filename: 'a.webm', contentType: 'audio/webm' }).field('durationSec', '12');
    expect(okRes.status).toBe(201);
    const audioId = okRes.body.data.id;

    const dl = await c.get(`/api/audio/${audioId}`);
    expect(dl.status).toBe(200);
    expect(Buffer.compare(dl.body as Buffer, webm)).toBe(0);

    const other = await newSurvivor();
    expect((await other.get(`/api/audio/${audioId}`)).status).toBe(404);
    expect((await c.delete(`/api/audio/${audioId}`)).status).toBe(200);
    expect((await c.get(`/api/audio/${audioId}`)).status).toBe(404);
    await settle();
  });
});
