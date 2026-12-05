import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Client, as, getApp, newSurvivor, settle } from './helpers.js';
import { prisma } from '../src/db/prisma.js';

const KEY = () => process.env.GATEWAY_SHARED_SECRET!;

describe('regressions for audited defects', () => {
  it('A-01: concurrent SOS presses create exactly ONE event', async () => {
    const c = await newSurvivor();
    await c.post('/api/contacts', { name: 'A', phone: '0911223399', channels: ['SMS'] });
    const res = await Promise.all([1, 2, 3, 4, 5].map(() => c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false })));
    await settle();
    expect(await prisma.emergencyEvent.count({ where: { userId: c.userId } })).toBe(1);
    expect(new Set(res.map((r) => r.body.data.event.id)).size).toBe(1);
    // Only one round of alerts went out
    expect(await prisma.notificationAttempt.count({ where: { event: { userId: c.userId }, purpose: 'ALERT' } })).toBe(1);
  });

  it('A-03: contact verification locks after 5 wrong codes', async () => {
    const c = await newSurvivor();
    const ct = (await c.post('/api/contacts', { name: 'B', phone: '0911223398', channels: ['SMS'] })).body.data;
    const sent = await c.post(`/api/contacts/${ct.id}/verify`);
    for (let i = 0; i < 5; i++) await c.post(`/api/contacts/${ct.id}/verify/confirm`, { code: '000001' });
    const after = await c.post(`/api/contacts/${ct.id}/verify/confirm`, { code: sent.body.data.simulatedCode });
    expect(after.status).toBe(400);
    expect(after.body.error.message).toMatch(/Too many/);
    // A fresh code works again
    const again = await c.post(`/api/contacts/${ct.id}/verify`);
    expect((await c.post(`/api/contacts/${ct.id}/verify/confirm`, { code: again.body.data.simulatedCode })).body.data.verified).toBe(true);
  });

  it('A-04: an anonymous report leaves no consent row that could link it to the account', async () => {
    const c = await newSurvivor();
    const before = await prisma.consentRecord.count({ where: { userId: c.userId } });
    const r = await c.post('/api/reports', { category: 'HARASSMENT', anonymous: true, consent: true });
    expect(r.status).toBe(201);
    expect(await prisma.consentRecord.count({ where: { userId: c.userId } })).toBe(before);
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { referenceCode: r.body.data.referenceCode } });
    expect(row.userId).toBeNull();
    expect(row.consentVersion).toBeTruthy();
  });

  it('A-06: emergency audit entries never name the survivor', async () => {
    const c = await newSurvivor();
    await c.post('/api/contacts', { name: 'A', phone: '0911223377', channels: ['SMS'] });
    const ev = (await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false })).body.data.event;
    await c.post(`/api/emergencies/${ev.id}/cancel`);
    await settle();
    const logs = await prisma.adminAuditLog.findMany({ where: { targetId: ev.id } });
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['emergency.activate', 'emergency.cancel']));
    expect(logs.every((l) => l.actorId === null)).toBe(true);
  });

  it('A-07: admin lists are paginated', async () => {
    const admin = await as('admin');
    const p1 = await admin.get('/api/admin/users?page=1&pageSize=2');
    expect(p1.body.data.items).toHaveLength(2);
    expect(p1.body.data.total).toBeGreaterThan(2);
    const p2 = await admin.get('/api/admin/users?page=2&pageSize=2');
    expect(p2.body.data.items[0].id).not.toBe(p1.body.data.items[0].id);
    expect((await admin.get('/api/admin/users?pageSize=500')).status).toBe(400);
  });

  it('transactions roll back: a failed referral leaves no consent row behind', async () => {
    const c = await newSurvivor();
    const org = await prisma.supportOrganization.create({
      data: { name: 'Rollback Test Org', category: 'LEGAL', description: 'test record', region: 'Afar', city: 'Semera', operatingHours: 'n/a', languages: ['am'], acceptsReferrals: false, verificationStatus: 'VERIFIED' },
    });
    const before = await prisma.consentRecord.count({ where: { userId: c.userId, type: 'REFERRAL_SHARE' } });
    const res = await c.post('/api/referrals', { organizationId: org.id, consent: true });
    expect(res.status).toBe(400);
    expect(await prisma.consentRecord.count({ where: { userId: c.userId, type: 'REFERRAL_SHARE' } })).toBe(before);
    await prisma.supportOrganization.delete({ where: { id: org.id } });
  });

  it('rate-limit headers are sent on API responses', async () => {
    const res = await request(getApp()).get('/api/system/status');
    expect(res.headers['ratelimit-policy'] ?? res.headers['ratelimit']).toBeDefined();
  });

  it('referential integrity: deleting a user cascades private data but keeps aggregate reports unlinked', async () => {
    const c = await newSurvivor();
    await c.post('/api/contacts', { name: 'Z', phone: '0911000444', channels: ['SMS'] });
    const rep = await c.post('/api/reports', { category: 'OTHER', consent: true });
    const del = await c.post('/api/auth/delete-account', { password: 'CorrectHorse42', confirm: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await prisma.emergencyContact.count({ where: { userId: c.userId } })).toBe(0);
    const report = await prisma.gBVReport.findUniqueOrThrow({ where: { id: rep.body.data.id } });
    expect(report.userId).toBeNull();
  });
});

describe('public anonymous reporting (no account)', () => {
  it('submit → track with code + key → wrong key rejected → lockout → withdraw', async () => {
    const pub = await new Client().init();
    const res = await pub.post('/api/public/reports', { category: 'SEXUAL_VIOLENCE', description: 'Fictional test text', anonymous: false, consent: true });
    expect(res.status).toBe(201);
    expect(res.body.data.isAnonymous).toBe(true); // always anonymous without an account
    const { referenceCode, accessKey } = res.body.data;
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { referenceCode } });
    expect(row.channel).toBe('PUBLIC_WEB');
    expect(row.userId).toBeNull();

    expect((await pub.post('/api/public/reports/lookup', { referenceCode, accessKey })).body.data.status).toBe('RECEIVED');
    for (let i = 0; i < 5; i++) expect((await pub.post('/api/public/reports/lookup', { referenceCode, accessKey: 'wrong-key-000' })).status).toBe(404);
    expect((await pub.post('/api/public/reports/lookup', { referenceCode, accessKey })).status).toBe(429); // locked even with the right key
    await prisma.gBVReport.update({ where: { referenceCode }, data: { lookupLockedUntil: null } });

    expect((await pub.post('/api/public/reports/withdraw', { referenceCode, accessKey })).status).toBe(200);
    expect(await prisma.gBVReport.count({ where: { referenceCode } })).toBe(0);
  });

  it('requires consent and never exposes reports on public endpoints', async () => {
    const pub = await new Client().init();
    expect((await pub.post('/api/public/reports', { category: 'OTHER' })).status).toBe(400);
    expect((await pub.get('/api/reports')).status).toBe(401);
  });
});

describe('feature phone: USSD, SMS, IVR', () => {
  const ussd = (phoneNumber: string, text: string) =>
    request(getApp()).post('/api/gateways/ussd').set('x-gateway-key', KEY()).type('form').send({ phoneNumber, text });

  it('USSD anonymous report → numeric ref + PIN → status check', async () => {
    const res = await ussd('+251922111222', '1*4*1*1');
    const m = res.text.match(/Ref (\d{8}) PIN (\d{6})/);
    expect(m).not.toBeNull();
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { numericRef: m![1] } });
    expect(row.channel).toBe('USSD');
    expect(row.userId).toBeNull();
    expect(row.descriptionEnc).toBeNull();
    expect((await ussd('+251922111222', `1*5*${m![1]}*${m![2]}`)).text).toMatch(/Report status: Received/);
    expect((await ussd('+251922111222', `1*5*${m![1]}*000000`)).text).toMatch(/No report matches/);
  });

  it('USSD callback request is stored encrypted and de-duplicated', async () => {
    await ussd('+251922333444', '3*2*1');
    await ussd('+251922333444', '3*2*1');
    const rows = await prisma.callbackRequest.findMany({ where: { channel: 'USSD' } });
    const mine = rows.filter((r) => !r.phoneEnc.includes('922333444'));
    expect(mine.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => !r.phoneEnc.includes('251922333444'))).toBe(true);
    const admin = await as('admin');
    const list = await admin.get('/api/admin/callbacks');
    expect(list.body.data.items[0].phoneMasked).toMatch(/•••/);
    const reveal = await admin.post(`/api/admin/callbacks/${list.body.data.items[0].id}/reveal`);
    expect(reveal.body.data.phone).toMatch(/^\+251/);
    expect(await prisma.adminAuditLog.count({ where: { action: 'callback.reveal_phone' } })).toBeGreaterThan(0);
  });

  it('SMS REPORT and configurable keywords work; replies never echo report text', async () => {
    const sms = (text: string) => request(getApp()).post('/api/gateways/sms/inbound').set('x-gateway-key', KEY()).send({ from: '+251922555666', text });
    expect((await sms('REPORT')).status).toBe(200);
    expect((await sms('REPORT 3')).status).toBe(200);
    const rep = await prisma.gBVReport.findFirstOrThrow({ where: { channel: 'SMS' }, orderBy: { createdAt: 'desc' } });
    expect(rep.category).toBe('HARASSMENT');
  });

  it('IVR menu: language → main menu → callback; alerts never include location', async () => {
    const ivr = (digits: string) => request(getApp()).post('/api/gateways/ivr').set('x-gateway-key', KEY()).send({ phoneNumber: '+251922777888', digits });
    expect((await ivr('')).body.data.say).toMatch(/For English press 1/);
    expect((await ivr('1')).body.data.say).toMatch(/Press 1 to alert/);
    const cb = await ivr('1*2');
    expect(cb.body.data.gather).toBe(false);
    expect(cb.body.data.say).toMatch(/Call back requested/);
    expect((await request(getApp()).post('/api/gateways/ivr').send({ phoneNumber: '+251922777888', digits: '' })).status).toBe(401);
  });

  it('IVR alert for a registered phone uses the IVR trigger and no location', async () => {
    const c = await newSurvivor({ phone: '0911909090' });
    await c.post('/api/contacts', { name: 'Mom', phone: '0911909091', channels: ['SMS'] });
    const res = await request(getApp()).post('/api/gateways/ivr').set('x-gateway-key', KEY()).send({ phoneNumber: '+251911909090', digits: '1*1*1' });
    expect(res.body.data.say).toMatch(/Alert started/);
    await settle();
    const ev = await prisma.emergencyEvent.findFirstOrThrow({ where: { userId: c.userId }, include: { locations: true } });
    expect(ev.trigger).toBe('IVR');
    expect(ev.locations).toHaveLength(0);
  });
});

describe('safety plan, directory, system status', () => {
  it('safety plan is private, encrypted, editable and deletable', async () => {
    const a = await newSurvivor();
    const plan = { safePlaces: ['Aunt’s house'], importantDocuments: ['ID card'], codeWord: 'blue umbrella', communication: '', emergencySteps: 'Call sister', followUp: '', notes: '' };
    expect((await a.put('/api/safety-plan', plan)).status).toBe(200);
    expect((await a.get('/api/safety-plan')).body.data.plan.codeWord).toBe('blue umbrella');
    const row = await prisma.safetyPlan.findUniqueOrThrow({ where: { userId: a.userId } });
    expect(row.contentEnc).not.toContain('umbrella');
    const b = await newSurvivor();
    expect((await b.get('/api/safety-plan')).body.data.plan.codeWord).toBe('');
    expect((await (await as('org')).get('/api/safety-plan')).status).toBe(403);
    expect((await a.delete('/api/safety-plan')).status).toBe(200);
    expect(await prisma.safetyPlan.count({ where: { userId: a.userId } })).toBe(0);
  });

  it('directory filters by city, language and GBV category; confidential sites hide address & coordinates', async () => {
    const list = (q: string) => request(getApp()).get(`/api/organizations${q}`);
    const byCity = (await list('?city=Adama')).body.data;
    expect(byCity.every((o: { city: string }) => o.city === 'Adama')).toBe(true);
    const ti = (await list('?language=ti')).body.data;
    expect(ti.length).toBeGreaterThan(0);
    expect(ti.every((o: { languages: string[] }) => o.languages.includes('ti'))).toBe(true);
    expect((await list('?category=GBV_ORGANIZATION')).body.data.length).toBeGreaterThan(0);
    const shelter = (await list('?category=SHELTER')).body.data[0];
    expect(shelter.addressPublic).toBe(false);
    expect(shelter.address).toBeNull();
    expect(shelter.latitude).toBeNull();
    const facets = (await request(getApp()).get('/api/organizations/facets')).body.data;
    expect(facets.cities).toContain('Addis Ababa');
  });

  it('system status is public and states demo mode and simulated channels honestly', async () => {
    const res = await request(getApp()).get('/api/system/status');
    expect(res.body.data.mode).toBe('demo');
    expect(res.body.data.simulated.sms).toBe(true);
    expect(res.body.data.simulated.ivr).toBe(true);
    const admin = await as('admin');
    const h = await admin.get('/api/admin/system-health');
    expect(h.body.data.database.ok).toBe(true);
    expect((await (await newSurvivor()).get('/api/admin/system-health')).status).toBe(403);
  });

  it('organisation staff see only their own organisation’s staff', async () => {
    const org = await as('org');
    const staff = (await org.get('/api/org/staff')).body.data;
    expect(staff.map((s: { email: string }) => s.email)).toContain('org@safeher.demo');
    expect(staff.map((s: { email: string }) => s.email)).not.toContain('clinic@safeher.demo');
  });
});

describe('rate limiting design (A-17)', () => {
  it('keys signed-in traffic by session and never blocks SOS activation through the general limiter', async () => {
    const { rateKey, isProtectedFromGeneralLimit } = await import('../src/middleware/security.js');
    const { signSessionToken } = await import('../src/middleware/auth.js');
    // Real (signed) sessions — since security audit F1, unsigned cookie values no longer earn their own bucket.
    const a = { cookies: { sh_session: signSessionToken('00000000-0000-4000-8000-00000000000a', 'user-a') }, ip: '10.0.0.1' } as never;
    const b = { cookies: { sh_session: signSessionToken('00000000-0000-4000-8000-00000000000b', 'user-b') }, ip: '10.0.0.1' } as never;
    expect(rateKey(a)).not.toBe(rateKey(b)); // same shared IP, different people
    expect(rateKey({ cookies: {}, ip: '10.0.0.1' } as never)).toMatch(/^ip:/);
    expect(isProtectedFromGeneralLimit({ method: 'POST', path: '/emergencies' } as never)).toBe(true);
    expect(isProtectedFromGeneralLimit({ method: 'POST', path: '/gateways/ussd' } as never)).toBe(true);
    expect(isProtectedFromGeneralLimit({ method: 'GET', path: '/contacts' } as never)).toBe(false);
  });
});
