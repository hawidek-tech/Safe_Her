/**
 * Seed data — ALL FICTIONAL.
 * Organisations are demo records (isDemo = true, never VERIFIED) and are shown in the UI as
 * "Demo — not a real organisation". Replace them with confirmed partners before launch.
 * Phone numbers use the reserved-looking 000 pattern and must not be dialled.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, type RoleName } from '@prisma/client';
import { encrypt, lookupHash } from '../src/utils/crypto.js';

const prisma = new PrismaClient();

export const DEMO_PASSWORDS = {
  admin: 'SafeHerAdmin2026',
  survivor: 'SafeHerDemo2026',
  org: 'SafeHerOrg2026',
  responder: 'SafeHerResp2026',
};

const ROLES: { name: RoleName; description: string; permissions: string[] }[] = [
  { name: 'SURVIVOR', description: 'Platform user seeking safety and support', permissions: [] },
  { name: 'ORG_STAFF', description: 'Staff of a verified support organisation', permissions: ['referrals:manage', 'organization:edit'] },
  {
    name: 'ADMIN',
    description: 'Platform administrator',
    permissions: ['admin:access', 'users:manage', 'organizations:verify', 'reports:read_sensitive', 'reports:update', 'audit:read', 'responders:verify', 'callbacks:manage'],
  },
  { name: 'RESPONDER_APPLICANT', description: 'Responder applicant — not verified, no access to survivor data', permissions: [] },
  { name: 'VERIFIED_VOLUNTEER', description: 'Verified, trained community volunteer', permissions: ['responder:respond'] },
  { name: 'SUPPORT_WORKER', description: 'Verified, trained professional support worker', permissions: ['responder:respond'] },
];

const ORGS = [
  { name: 'Demo: Meskerem Women’s Health Centre', category: 'HEALTHCARE', region: 'Addis Ababa', city: 'Addis Ababa', hours: 'Open 24 hours', desc: 'Fictional demo clinic offering post-violence medical care, emergency contraception and HIV prevention (PEP) within 72 hours.', langs: ['am', 'en', 'om'] },
  { name: 'Demo: Tesfa Legal Aid Network', category: 'LEGAL', region: 'Addis Ababa', city: 'Addis Ababa', hours: 'Mon–Fri 8:30–17:00', desc: 'Fictional demo legal-aid service: free advice on protection, family law and court processes.', langs: ['am', 'en'] },
  { name: 'Demo: Birhan Counselling Collective', category: 'COUNSELLING', region: 'Oromia', city: 'Adama', hours: 'Mon–Sat 9:00–18:00', desc: 'Fictional demo psychosocial support: individual and group counselling with trained counsellors.', langs: ['om', 'am'] },
  { name: 'Demo: Selam Safe House', category: 'SHELTER', region: 'Amhara', city: 'Bahir Dar', hours: 'Intake 24 hours by phone', desc: 'Fictional demo shelter offering temporary safe accommodation for women and their children.', langs: ['am'] },
  { name: 'Demo: One-Stop Crisis Centre Mekelle', category: 'CRISIS_CENTRE', region: 'Tigray', city: 'Mekelle', hours: 'Open 24 hours', desc: 'Fictional demo crisis centre combining medical, psychosocial and legal referral services in one place.', langs: ['ti', 'am'] },
  { name: 'Demo: Hawassa Community Support Circle', category: 'SOCIAL_SUPPORT', region: 'Sidama', city: 'Hawassa', hours: 'Mon–Fri 9:00–17:00', desc: 'Fictional demo social-support group: livelihood help, peer support and school re-entry for girls.', langs: ['am', 'en'] },
  { name: 'Demo: Dire Dawa Emergency Response Desk', category: 'EMERGENCY', region: 'Dire Dawa', city: 'Dire Dawa', hours: 'Open 24 hours', desc: 'Fictional demo emergency desk coordinating urgent transport to health facilities.', langs: ['am', 'om', 'en'] },
  { name: 'Demo: Jimma Girls’ Rights Clinic', category: 'LEGAL', region: 'Oromia', city: 'Jimma', hours: 'Tue–Sat 9:00–16:00', desc: 'Fictional demo legal clinic focused on child marriage prevention and girls’ rights.', langs: ['om', 'am'] },
  { name: 'Demo: Enat Women’s Rights Association', category: 'GBV_ORGANIZATION', region: 'Addis Ababa', city: 'Addis Ababa', hours: 'Mon–Fri 8:30–17:30', desc: 'Fictional demo GBV organisation offering case management, accompaniment and survivor support groups.', langs: ['am', 'en', 'om', 'ti'] },
] as const;

/** Fictional placement near each city centre (for the Nearby Help Finder demo). Confidential sites stay unpublished. */
const SITE: Record<string, { lat: number; lng: number; addressPublic: boolean; accessibility?: string }> = {
  Meskerem: { lat: 9.03, lng: 38.74, addressPublic: true, accessibility: 'Step-free entrance; female staff available' },
  Tesfa: { lat: 9.02, lng: 38.76, addressPublic: true, accessibility: 'Ground-floor office' },
  Birhan: { lat: 8.54, lng: 39.27, addressPublic: true },
  'Selam Safe House': { lat: 11.59, lng: 37.39, addressPublic: false, accessibility: 'Location shared only after an intake call' },
  Mekelle: { lat: 13.49, lng: 39.47, addressPublic: true, accessibility: 'Wheelchair accessible' },
  Hawassa: { lat: 7.06, lng: 38.48, addressPublic: true },
  'Dire Dawa': { lat: 9.59, lng: 41.86, addressPublic: true },
  Jimma: { lat: 7.67, lng: 36.83, addressPublic: true },
  Enat: { lat: 9.01, lng: 38.77, addressPublic: true, accessibility: 'Sign-language interpreter on request' },
};
const siteFor = (name: string) => Object.entries(SITE).find(([k]) => name.includes(k))?.[1];

async function main() {
  for (const r of ROLES) {
    await prisma.role.upsert({
      where: { name: r.name },
      create: { name: r.name, description: r.description, permissions: r.permissions },
      update: { description: r.description, permissions: r.permissions },
    });
  }
  const roles = Object.fromEntries((await prisma.role.findMany()).map((r) => [r.name, r.id])) as Record<RoleName, number>;

  const orgIds: string[] = [];
  for (const [i, o] of ORGS.entries()) {
    const existing = await prisma.supportOrganization.findFirst({ where: { name: o.name } });
    const data = {
      name: o.name,
      category: o.category,
      description: o.desc,
      region: o.region,
      city: o.city,
      address: 'Fictional address (demo record)',
      phone: `+251 000 000 ${String(100 + i).padStart(3, '0')}`,
      email: `demo${i + 1}@example.org`,
      operatingHours: o.hours,
      languages: [...o.langs],
      isDemo: true,
      verificationStatus: 'UNVERIFIED' as const,
      latitude: siteFor(o.name)?.lat ?? null,
      longitude: siteFor(o.name)?.lng ?? null,
      addressPublic: siteFor(o.name)?.addressPublic ?? true,
      accessibilityInfo: siteFor(o.name)?.accessibility ?? null,
    };
    const org = existing
      ? await prisma.supportOrganization.update({ where: { id: existing.id }, data })
      : await prisma.supportOrganization.create({ data });
    orgIds.push(org.id);
  }

  const upsertUser = async (email: string, displayName: string, password: string, role: RoleName, extra: Record<string, unknown> = {}) =>
    prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        displayName,
        passwordHash: await bcrypt.hash(password, 12),
        roleId: roles[role],
        deviceSettings: role === 'SURVIVOR' ? { create: {} } : undefined,
        voiceSettings: role === 'SURVIVOR' ? { create: {} } : undefined,
        ...extra,
      },
    });

  await upsertUser('admin@safeher.demo', 'Platform Admin', DEMO_PASSWORDS.admin, 'ADMIN');
  await upsertUser('org@safeher.demo', 'Tesfa Intake Officer', DEMO_PASSWORDS.org, 'ORG_STAFF', { organizationId: orgIds[1] });
  await upsertUser('clinic@safeher.demo', 'Meskerem Nurse Lead', DEMO_PASSWORDS.org, 'ORG_STAFF', { organizationId: orgIds[0] });

  const demoPhone = '+251911000001';
  const survivor = await upsertUser('demo@safeher.demo', 'Liya', DEMO_PASSWORDS.survivor, 'SURVIVOR', {
    phoneEnc: encrypt(demoPhone),
    phoneHash: lookupHash(demoPhone),
  });
  if ((await prisma.emergencyContact.count({ where: { userId: survivor.id } })) === 0) {
    await prisma.emergencyContact.createMany({
      data: [
        { userId: survivor.id, nameEnc: encrypt('Selam (sister)'), phoneEnc: encrypt('+251911000101'), relationship: 'Sister', channels: ['SMS'], canReceiveLocation: true, verifiedAt: new Date() },
        // Ends in 0000: the SMS simulator reports a delivery failure, demonstrating the FAILED path.
        { userId: survivor.id, nameEnc: encrypt('Hanna (friend)'), phoneEnc: encrypt('+251911000000'), relationship: 'Friend', channels: ['SMS', 'PUSH'], canReceiveLocation: false },
      ],
    });
  }
  if ((await prisma.consentRecord.count({ where: { userId: survivor.id } })) === 0) {
    await prisma.consentRecord.create({ data: { userId: survivor.id, type: 'TERMS_PRIVACY', granted: true, textVersion: '2026-12-v1' } });
  }

  // A second survivor so privacy isolation can be demonstrated.
  await upsertUser('demo2@safeher.demo', 'Meron', DEMO_PASSWORDS.survivor, 'SURVIVOR');

  // ---------- Fictional responders at each verification stage ----------
  const now = Date.now();
  const responders = [
    { email: 'volunteer@safeher.demo', name: 'Abebech (Demo Volunteer)', role: 'VERIFIED_VOLUNTEER' as const, type: 'VOLUNTEER' as const, status: 'APPROVED' as const, areas: ['Addis Ababa', 'Bole'], langs: ['am', 'en'], available: true, base: '9.0108,38.7613', org: null },
    { email: 'worker@safeher.demo', name: 'Tigist (Demo Support Worker)', role: 'SUPPORT_WORKER' as const, type: 'SUPPORT_WORKER' as const, status: 'APPROVED' as const, areas: ['Addis Ababa'], langs: ['am', 'om'], available: true, base: '9.0300,38.7400', org: orgIds[0] },
    { email: 'applicant@safeher.demo', name: 'Saba (Demo Applicant)', role: 'RESPONDER_APPLICANT' as const, type: 'VOLUNTEER' as const, status: 'APPLIED' as const, areas: ['Adama'], langs: ['om', 'am'], available: false, base: null, org: null },
    { email: 'suspended@safeher.demo', name: 'Kidist (Demo, suspended)', role: 'RESPONDER_APPLICANT' as const, type: 'VOLUNTEER' as const, status: 'SUSPENDED' as const, areas: ['Addis Ababa'], langs: ['am'], available: false, base: null, org: null },
  ];
  for (const r of responders) {
    const u = await upsertUser(r.email, r.name, DEMO_PASSWORDS.responder, r.role, r.org ? {} : {});
    const approved = r.status === 'APPROVED';
    await prisma.responderProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        type: r.type,
        status: r.status,
        organizationId: r.org,
        qualificationsEnc: encrypt('Fictional demo applicant. Completed survivor-centred psychological first aid (demo).'),
        trainingStatus: approved || r.status === 'SUSPENDED' ? 'COMPLETED' : 'IN_PROGRESS',
        trainingCompletedAt: approved ? new Date(now - 60 * 86400_000) : null,
        serviceAreas: r.areas,
        languages: r.langs,
        confidentialityAgreedAt: new Date(),
        boundariesAgreedAt: new Date(),
        identityVerifiedAt: approved ? new Date(now - 30 * 86400_000) : null,
        verificationExpiresAt: approved ? new Date(now + 300 * 86400_000) : null,
        decisionReason: r.status === 'SUSPENDED' ? 'Demo: suspended pending refresher training' : null,
        isAvailable: r.available,
        baseLocationEnc: r.base ? encrypt(r.base) : null,
      },
    });
  }

  // ---------- Sample history for the demo survivor (only on a fresh database) ----------
  if ((await prisma.emergencyEvent.count({ where: { userId: survivor.id } })) === 0) {
    await prisma.emergencyEvent.create({
      data: { userId: survivor.id, trigger: 'BUTTON', status: 'RESOLVED', isSimulated: true, activatedAt: new Date(now - 5 * 86400_000), resolvedAt: new Date(now - 5 * 86400_000 + 20 * 60_000) },
    });
  }
  if ((await prisma.referral.count({ where: { userId: survivor.id } })) === 0) {
    const consent = await prisma.consentRecord.create({ data: { userId: survivor.id, type: 'REFERRAL_SHARE', granted: true, textVersion: '2026-12-v1' } });
    const ref = await prisma.referral.create({
      data: {
        userId: survivor.id,
        organizationId: orgIds[0],
        serviceCategory: 'HEALTHCARE',
        status: 'ACCEPTED',
        messageEnc: encrypt('Sample referral (fictional demo data).'),
        consentId: consent.id,
        updates: {
          create: [
            { status: 'SUBMITTED', actorRole: 'SURVIVOR', createdAt: new Date(now - 3 * 86400_000) },
            { status: 'PENDING', actorRole: 'ORG_STAFF', createdAt: new Date(now - 3 * 86400_000 + 3600_000) },
            { status: 'ACCEPTED', actorRole: 'ORG_STAFF', noteEnc: encrypt('We can see you this week. Reply through SafeHer if you want to change the time. (demo)'), createdAt: new Date(now - 2 * 86400_000) },
          ],
        },
      },
    });
    await prisma.consentRecord.update({ where: { id: consent.id }, data: { subjectId: ref.id } });
  }

  console.log('Seed complete (fictional data only).');
  console.log('  admin@safeher.demo  /', DEMO_PASSWORDS.admin);
  console.log('  demo@safeher.demo   /', DEMO_PASSWORDS.survivor, ' (phone', demoPhone + ')');
  console.log('  org@safeher.demo    /', DEMO_PASSWORDS.org, ' (Demo: Tesfa Legal Aid Network)');
  console.log('  clinic@safeher.demo /', DEMO_PASSWORDS.org, ' (Demo: Meskerem Women’s Health Centre)');
  console.log('  volunteer@safeher.demo · worker@safeher.demo · applicant@safeher.demo /', DEMO_PASSWORDS.responder);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
