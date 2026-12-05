import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Client, getApp, newSurvivor } from './helpers.js';
import { prisma } from '../src/db/prisma.js';

const NEW = ['DIGITAL_VIOLENCE', 'FORCED_CHILD_MARRIAGE'] as const;
const OLD = ['DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE', 'OTHER'];

describe('report categories added 2026-12-05 (additive migration)', () => {
  it('the database column keeps every existing value in order and appends the new ones', async () => {
    const rows = await prisma.$queryRawUnsafe<{ COLUMN_TYPE: string }[]>(
      "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'GBVReport' AND COLUMN_NAME = 'category'",
    );
    const values = [...rows[0].COLUMN_TYPE.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
    expect(values).toEqual([...OLD, ...NEW]);
  });

  it.each(NEW)('confidential (linked) report with %s', async (category) => {
    const c = await newSurvivor();
    const res = await c.post('/api/reports', { category, description: 'Fictional', consent: true });
    expect(res.status).toBe(201);
    expect((await c.get('/api/reports')).body.data[0].category).toBe(category);
  });

  it.each(NEW)('anonymous report without an account with %s', async (category) => {
    const pub = await new Client().init();
    const res = await pub.post('/api/public/reports', { category, consent: true });
    expect(res.status).toBe(201);
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { referenceCode: res.body.data.referenceCode } });
    expect(row.category).toBe(category);
    expect(row.userId).toBeNull();
  });

  it('still rejects unknown categories', async () => {
    const pub = await new Client().init();
    expect((await pub.post('/api/public/reports', { category: 'FORCED_MARRIAGE', consent: true })).status).toBe(400);
  });

  it('USSD keypad numbering is unchanged for basic phones (8 = Other, 9 = invalid)', async () => {
    const ussd = (text: string) =>
      request(getApp()).post('/api/gateways/ussd').set('x-gateway-key', process.env.GATEWAY_SHARED_SECRET!).type('form')
        .send({ sessionId: 'cat-test', phoneNumber: '+251911000099', text });
    const done = await ussd('1*4*8*1');
    expect(done.text).toMatch(/^END /);
    const latest = await prisma.gBVReport.findFirstOrThrow({ where: { channel: 'USSD' }, orderBy: { createdAt: 'desc' } });
    expect(latest.category).toBe('OTHER');
    expect((await ussd('1*4*9')).text).toMatch(/^END Invalid/);
  });
});
