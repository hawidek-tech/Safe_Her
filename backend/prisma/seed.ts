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
};

const ROLES: { name: RoleName; description: string; permissions: string[] }[] = [
  { name: 'SURVIVOR', description: 'Platform user seeking safety and support', permissions: [] },
  { name: 'ORG_STAFF', description: 'Staff of a verified support organisation', permissions: ['referrals:manage', 'organization:edit'] },
  {
    name: 'ADMIN',
    description: 'Platform administrator',
    permissions: ['admin:access', 'users:manage', 'organizations:verify', 'reports:read_sensitive', 'reports:update', 'audit:read'],
  },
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
] as const;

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

  console.log('Seed complete (fictional data only).');
  console.log('  admin@safeher.demo  /', DEMO_PASSWORDS.admin);
  console.log('  demo@safeher.demo   /', DEMO_PASSWORDS.survivor, ' (phone', demoPhone + ')');
  console.log('  org@safeher.demo    /', DEMO_PASSWORDS.org, ' (Demo: Tesfa Legal Aid Network)');
  console.log('  clinic@safeher.demo /', DEMO_PASSWORDS.org, ' (Demo: Meskerem Women’s Health Centre)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
