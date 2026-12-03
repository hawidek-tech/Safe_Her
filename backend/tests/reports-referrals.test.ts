import { describe, expect, it } from 'vitest';
import { as, newSurvivor } from './helpers.js';
import { prisma } from '../src/db/prisma.js';

const tesfaId = async () => (await prisma.supportOrganization.findFirstOrThrow({ where: { name: { contains: 'Tesfa' } } })).id;

describe('confidential reports', () => {
  it('requires consent and a valid category', async () => {
    const c = await newSurvivor();
    expect((await c.post('/api/reports', { category: 'DOMESTIC_VIOLENCE' })).status).toBe(400);
    expect((await c.post('/api/reports', { category: 'NOPE', consent: true })).status).toBe(400);
  });

  it('creates a linked report with a reference code and encrypted description', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/reports', { category: 'HARASSMENT', description: 'Private details here', consent: true });
    expect(res.status).toBe(201);
    expect(res.body.data.referenceCode).toMatch(/^SH-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(res.body.data.accessKey).toBeNull();
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.descriptionEnc).not.toContain('Private');
    const list = await c.get('/api/reports');
    expect(list.body.data[0].description).toBe('Private details here');
  });

  it('anonymous reports are not linked to the account and can be checked with code + key', async () => {
    const c = await newSurvivor();
    const res = await c.post('/api/reports', { category: 'OTHER', anonymous: true, consent: true });
    expect(res.body.data.id).toBeNull();
    expect(res.body.data.accessKey).toBeTruthy();
    const row = await prisma.gBVReport.findUniqueOrThrow({ where: { referenceCode: res.body.data.referenceCode } });
    expect(row.userId).toBeNull();
    expect((await c.get('/api/reports')).body.data).toHaveLength(0);
    const look = await c.post('/api/reports/lookup', { referenceCode: res.body.data.referenceCode, accessKey: res.body.data.accessKey });
    expect(look.body.data.status).toBe('RECEIVED');
    expect((await c.post('/api/reports/lookup', { referenceCode: res.body.data.referenceCode, accessKey: 'wrong-key-123' })).status).toBe(404);
  });

  it('other survivors and organisations cannot read a report', async () => {
    const a = await newSurvivor();
    const r = await a.post('/api/reports', { category: 'HARASSMENT', description: 'secret', consent: true });
    const b = await newSurvivor();
    expect((await b.get(`/api/reports/${r.body.data.id}`)).status).toBe(404);
    const org = await as('org');
    expect((await org.get(`/api/reports/${r.body.data.id}`)).status).toBe(403);
  });

  it('admin list shows metadata only; viewing content needs a reason and is audited', async () => {
    const a = await newSurvivor();
    const r = await a.post('/api/reports', { category: 'ECONOMIC_ABUSE', description: 'very private', consent: true });
    const admin = await as('admin');
    const list = await admin.get('/api/admin/reports');
    const item = list.body.data.items.find((x: { id: string }) => x.id === r.body.data.id);
    expect(item).toBeDefined();
    expect(item).not.toHaveProperty('description');
    expect(JSON.stringify(list.body)).not.toContain('very private');

    expect((await admin.post(`/api/admin/reports/${r.body.data.id}/view`, {})).status).toBe(400);
    const view = await admin.post(`/api/admin/reports/${r.body.data.id}/view`, { reason: 'Follow-up requested by survivor' });
    expect(view.body.data.description).toBe('very private');
    const log = await prisma.adminAuditLog.findFirst({ where: { action: 'report.view_sensitive', targetId: r.body.data.id } });
    expect(log?.reason).toBe('Follow-up requested by survivor');
  });
});

describe('referrals', () => {
  it('requires explicit consent and never attaches a report automatically', async () => {
    const c = await newSurvivor({ phone: '0911765432' });
    const orgId = await tesfaId();
    await c.post('/api/reports', { category: 'DOMESTIC_VIOLENCE', description: 'linked report', consent: true });
    expect((await c.post('/api/referrals', { organizationId: orgId })).status).toBe(400);

    const preview = await c.post('/api/referrals/preview', { organizationId: orgId, message: 'Need legal advice', shareDisplayName: true });
    expect(preview.body.data.fields.report).toBeNull();
    expect(preview.body.data.fields.phone).toBeNull();
    expect(preview.body.data.organization.isDemo).toBe(true);

    const created = await c.post('/api/referrals', { organizationId: orgId, message: 'Need legal advice', shareDisplayName: true, consent: true });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('SUBMITTED');
    expect(created.body.data.shared.reportReference).toBeNull();
    const consent = await prisma.consentRecord.findFirst({ where: { subjectId: created.body.data.id, type: 'REFERRAL_SHARE' } });
    expect(consent?.granted).toBe(true);
  });

  it('organisation workflow: only the target org can see it; transitions are validated', async () => {
    const c = await newSurvivor({ phone: '0911765433' });
    const orgId = await tesfaId();
    const ref = (await c.post('/api/referrals', { organizationId: orgId, sharePhone: true, preferredContact: 'PHONE', consent: true })).body.data;

    const otherOrg = await as('clinic');
    expect((await otherOrg.get(`/api/org/referrals/${ref.id}`)).status).toBe(404);
    expect((await otherOrg.get('/api/org/referrals')).body.data.find((r: { id: string }) => r.id === ref.id)).toBeUndefined();

    const org = await as('org');
    const inbox = await org.get('/api/org/referrals');
    const listed = inbox.body.data.find((r: { id: string }) => r.id === ref.id);
    expect(listed).toBeDefined();
    expect(listed).not.toHaveProperty('shared'); // details only on the authorised detail view

    const detail = await org.get(`/api/org/referrals/${ref.id}`);
    expect(detail.body.data.status).toBe('PENDING');
    expect(detail.body.data.shared.phone).toBe('+251911765433');
    expect(detail.body.data.shared.displayName).toBeNull(); // not consented

    expect((await org.patch(`/api/org/referrals/${ref.id}`, { status: 'COMPLETED' })).status).toBe(400);
    expect((await org.patch(`/api/org/referrals/${ref.id}`, { status: 'ACCEPTED', note: 'We will call you' })).status).toBe(200);
    expect((await org.patch(`/api/org/referrals/${ref.id}`, { status: 'IN_PROGRESS' })).status).toBe(200);

    const mine = await c.get(`/api/referrals/${ref.id}`);
    expect(mine.body.data.status).toBe('IN_PROGRESS');
    expect(mine.body.data.updates.map((u: { status: string }) => u.status)).toEqual(['SUBMITTED', 'PENDING', 'ACCEPTED', 'IN_PROGRESS']);
    expect(mine.body.data.updates[2].note).toBe('We will call you');
  });

  it('withdrawing removes shared details from the organisation view', async () => {
    const c = await newSurvivor();
    const ref = (await c.post('/api/referrals', { organizationId: await tesfaId(), message: 'hello', consent: true })).body.data;
    expect((await c.post(`/api/referrals/${ref.id}/withdraw`)).body.data.status).toBe('WITHDRAWN');
    const org = await as('org');
    const detail = await org.get(`/api/org/referrals/${ref.id}`);
    expect(detail.body.data).not.toHaveProperty('shared');
  });

  it('a survivor cannot attach someone else\'s report', async () => {
    const a = await newSurvivor();
    const r = await a.post('/api/reports', { category: 'HARASSMENT', consent: true });
    const b = await newSurvivor();
    const res = await b.post('/api/referrals', { organizationId: await tesfaId(), reportId: r.body.data.id, consent: true });
    expect(res.status).toBe(404);
  });
});

describe('organisation directory & verification', () => {
  it('demo organisations are flagged and can never be verified', async () => {
    const c = await newSurvivor();
    const list = (await c.get('/api/organizations')).body.data;
    expect(list.length).toBeGreaterThan(0);
    for (const o of list) {
      if (o.isDemo) expect(o.verificationStatus).not.toBe('VERIFIED');
    }
    const admin = await as('admin');
    const res = await admin.patch(`/api/admin/organizations/${list[0].id}/verification`, { status: 'VERIFIED' });
    expect(res.status).toBe(400);
  });

  it('a newly created real organisation appears in the directory only after verification', async () => {
    const admin = await as('admin');
    const created = await admin.post('/api/admin/organizations', {
      name: 'Test Real Org', category: 'LEGAL', description: 'A test organisation record', region: 'Afar', city: 'Semera',
      operatingHours: 'Mon-Fri', languages: ['am'],
    });
    expect(created.status).toBe(201);
    const c = await newSurvivor();
    const before = (await c.get('/api/organizations?q=Test%20Real')).body.data;
    expect(before).toHaveLength(0);
    await admin.patch(`/api/admin/organizations/${created.body.data.id}/verification`, { status: 'VERIFIED', reason: 'Documents checked' });
    const after = (await c.get('/api/organizations?q=Test%20Real')).body.data;
    expect(after[0].verificationStatus).toBe('VERIFIED');
  });
});
