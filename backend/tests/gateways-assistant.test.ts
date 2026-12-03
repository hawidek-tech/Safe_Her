import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getApp, newSurvivor, settle, as } from './helpers.js';
import { pendingDispatches } from '../src/services/emergency.service.js';
import { prisma } from '../src/db/prisma.js';

const KEY = () => process.env.GATEWAY_SHARED_SECRET!;

describe('USSD & SMS gateways', () => {
  it('rejects callbacks without the gateway key', async () => {
    const res = await request(getApp()).post('/api/gateways/ussd').type('form').send({ phoneNumber: '+251911000001', text: '' });
    expect(res.status).toBe(401);
  });

  it('walks the USSD menus in each language', async () => {
    const ussd = (text: string) =>
      request(getApp()).post('/api/gateways/ussd').set('x-gateway-key', KEY()).type('form').send({ sessionId: 's1', phoneNumber: '+251911000001', text });
    expect((await ussd('')).text).toMatch(/^CON SafeHer\n1 English/);
    expect((await ussd('1')).text).toContain('1 Emergency help');
    expect((await ussd('3')).text).toContain('አስቸኳይ እርዳታ'); // Amharic menu
    expect((await ussd('1*6')).text).toContain('2 Safety planning');
    expect((await ussd('1*6*1')).text).toMatch(/^END .*991/);
    expect((await ussd('1*3*2')).text).toContain('[DEMO]');
    expect((await ussd('1*1*2')).text).toMatch(/^END No alert was sent/);
    expect((await ussd('9')).text).toMatch(/^END/);
  });

  it('USSD alert triggers the emergency workflow without location for registered phones', async () => {
    const c = await newSurvivor({ phone: '0911888777' });
    await c.post('/api/contacts', { name: 'Aunt', phone: '0911888111', channels: ['SMS'], canReceiveLocation: true });
    const res = await request(getApp())
      .post('/api/gateways/ussd').set('x-gateway-key', KEY()).type('form')
      .send({ phoneNumber: '+251911888777', text: '1*1*1' });
    expect(res.text).toMatch(/^END Alert started.*1 trusted contact/);
    await settle();
    const ev = await prisma.emergencyEvent.findFirstOrThrow({ where: { userId: c.userId }, include: { locations: true } });
    expect(ev.trigger).toBe('USSD');
    expect(ev.locationShared).toBe(false);
    expect(ev.locations).toHaveLength(0);
  });

  it('USSD tells unregistered numbers how to get help instead of pretending', async () => {
    const res = await request(getApp())
      .post('/api/gateways/ussd').set('x-gateway-key', KEY()).type('form')
      .send({ phoneNumber: '+251922000999', text: '1*1*1' });
    expect(res.text).toMatch(/no SafeHer contacts/);
  });

  it('SMS keywords: HELP alerts, SAFE resolves', async () => {
    const c = await newSurvivor({ phone: '0911777666' });
    await c.post('/api/contacts', { name: 'Bro', phone: '0911777111', channels: ['SMS'] });
    const sms = (text: string) =>
      request(getApp()).post('/api/gateways/sms/inbound').set('x-gateway-key', KEY()).send({ from: '+251911777666', text });
    expect((await sms('help')).status).toBe(200);
    await settle();
    const ev = await prisma.emergencyEvent.findFirstOrThrow({ where: { userId: c.userId } });
    expect(ev.trigger).toBe('SMS');
    await sms('SAFE');
    expect((await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: ev.id } })).status).toBe('RESOLVED');
    await settle();
  });

  it('delivery-report webhook updates attempt status (idempotent)', async () => {
    const c = await newSurvivor();
    await c.post('/api/contacts', { name: 'Z', phone: '0911444555', channels: ['SMS'] });
    const ev = (await c.post('/api/emergencies', { trigger: 'BUTTON', shareLocation: false })).body.data.event;
    await Promise.all([...pendingDispatches]); // dispatch done: provider message id assigned
    const attempt = await prisma.notificationAttempt.findFirstOrThrow({ where: { eventId: ev.id } });
    expect(attempt.providerMessageId).toBeTruthy();
    const send = () =>
      request(getApp())
        .post('/api/gateways/sms/delivery').set('x-gateway-key', KEY()).type('form')
        .send({ id: attempt.providerMessageId, status: 'Success' });
    expect((await send()).body.data.matched).toBe(true);
    expect((await send()).body.data.matched).toBe(true); // repeated receipts are harmless
    const after = await prisma.notificationAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(after.status).toBe('DELIVERED');
    expect(after.deliveredAt).not.toBeNull();
    const unknown = await request(getApp())
      .post('/api/gateways/sms/delivery').set('x-gateway-key', KEY()).type('form').send({ id: 'nope', status: 'Success' });
    expect(unknown.body.data.matched).toBe(false);
    await settle();
  });

  it('simulator uses only the signed-in user\'s own phone', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/simulator/ussd', { text: '1*1*1' });
    expect(res.body.data.simulated).toBe(true);
    expect(res.body.data.response).toMatch(/no SafeHer contacts/);
  });
});

describe('responsible assistant (curated mode)', () => {
  it('answers in the requested language with navigation suggestions', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/assistant/chat', { messages: [{ role: 'user', content: 'How do I report?' }], language: 'am' });
    expect(res.body.data.source).toBe('curated');
    expect(res.body.data.reply).toContain('ሪፖርት');
    expect(res.body.data.suggestions[0].to).toBe('/dashboard/reports/new');
  });

  it('puts immediate-danger guidance first in a crisis', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/assistant/chat', { messages: [{ role: 'user', content: 'he is hitting me right now' }], language: 'en' });
    expect(res.body.data.crisis).toBe(true);
    expect(res.body.data.reply).toMatch(/^If you are in danger now/);
    expect(res.body.data.reply).toContain('991');
  });

  it('never claims to take actions or pressure reporting', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/assistant/chat', { messages: [{ role: 'user', content: 'can you report for me' }], language: 'en' });
    expect(res.body.data.reply).toMatch(/your choice/i);
    expect(res.body.data.reply).not.toMatch(/I (have|will) (submit|report|send)/i);
  });
});

describe('admin analytics & audit', () => {
  it('analytics are aggregate only and suppress small regional counts', async () => {
    const c = await newSurvivor();
    await c.post('/api/reports', { category: 'HARASSMENT', region: 'Gambela', consent: true });
    const admin = await as('admin');
    const a = await admin.get('/api/admin/analytics');
    expect(a.status).toBe(200);
    const gambela = a.body.data.reportsByRegion.find((r: { key: string }) => r.key === 'Gambela');
    expect(gambela.suppressed).toBe(true);
    expect(gambela.count).toBeNull();
    expect(a.body.data.alertsDaily).toHaveLength(14);
    const em = await admin.get('/api/admin/emergencies');
    for (const e of em.body.data.items) expect(e.user).toMatch(/^U-[0-9A-F]{6}$/);
    const logs = await admin.get('/api/admin/audit-logs?page=1&pageSize=5');
    expect(logs.body.data.items.length).toBeGreaterThan(0);
  });
});
