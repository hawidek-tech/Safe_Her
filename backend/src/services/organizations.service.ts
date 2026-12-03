import type { Prisma, ServiceCategory, VerificationStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { ApiError } from '../utils/http.js';
import { audit } from './audit.service.js';

export interface OrgFilters {
  q?: string;
  category?: ServiceCategory;
  region?: string;
  city?: string;
  language?: string;
  includeUnverified?: boolean;
}

const publicView = (o: Awaited<ReturnType<typeof prisma.supportOrganization.findFirstOrThrow>>) => ({
  id: o.id,
  name: o.name,
  category: o.category,
  description: o.description,
  region: o.region,
  city: o.city,
  // Confidential sites (e.g. safe houses) never publish address or coordinates.
  address: o.addressPublic ? o.address : null,
  addressPublic: o.addressPublic,
  latitude: o.addressPublic ? o.latitude : null,
  longitude: o.addressPublic ? o.longitude : null,
  accessibilityInfo: o.accessibilityInfo,
  hoursVerified: o.hoursVerified,
  lastVerifiedAt: o.verifiedAt,
  phone: o.phone,
  email: o.email,
  website: o.website,
  operatingHours: o.operatingHours,
  languages: o.languages as string[],
  verificationStatus: o.verificationStatus,
  /** Demo records must be shown as "Demo – not a real organisation", never as verified. */
  isDemo: o.isDemo,
  acceptsReferrals: o.acceptsReferrals,
  updatedAt: o.updatedAt,
});

export type PublicOrg = ReturnType<typeof publicView>;

/** Public directory: verified organisations + clearly-flagged demo records. Suspended orgs are hidden. */
export async function listOrganizations(f: OrgFilters) {
  const where: Prisma.SupportOrganizationWhereInput = {
    category: f.category,
    region: f.region ? { equals: f.region } : undefined,
    city: f.city ? { equals: f.city } : undefined,
    ...(f.language ? { languages: { array_contains: f.language } } : {}),
    AND: [
      // Real organisations appear only once VERIFIED. Demo records (never verifiable) appear flagged as demo.
      f.includeUnverified
        ? { verificationStatus: { not: 'SUSPENDED' } }
        : { OR: [{ verificationStatus: 'VERIFIED' }, { isDemo: true, verificationStatus: { not: 'SUSPENDED' } }] },
      f.q ? { OR: [{ name: { contains: f.q } }, { description: { contains: f.q } }, { city: { contains: f.q } }] } : {},
    ],
  };
  const rows = await prisma.supportOrganization.findMany({ where, orderBy: [{ isDemo: 'asc' }, { name: 'asc' }] });
  return rows.map(publicView);
}

export async function listFacets() {
  const rows = await prisma.supportOrganization.findMany({
    where: { OR: [{ verificationStatus: 'VERIFIED' }, { isDemo: true, verificationStatus: { not: 'SUSPENDED' } }] },
    select: { region: true, city: true },
  });
  return {
    regions: [...new Set(rows.map((r) => r.region))].sort(),
    cities: [...new Set(rows.map((r) => r.city))].sort(),
  };
}

export async function listRegions() {
  const rows = await prisma.supportOrganization.findMany({
    where: { OR: [{ verificationStatus: 'VERIFIED' }, { isDemo: true, verificationStatus: { not: 'SUSPENDED' } }] },
    distinct: ['region'],
    select: { region: true },
    orderBy: { region: 'asc' },
  });
  return rows.map((r) => r.region);
}

export async function getOrganization(id: string) {
  const o = await prisma.supportOrganization.findFirst({ where: { id, verificationStatus: { not: 'SUSPENDED' } } });
  if (!o) throw ApiError.notFound('Organisation not found');
  return publicView(o);
}

export interface OrgProfileInput {
  description?: string;
  address?: string | null;
  addressPublic?: boolean;
  accessibilityInfo?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  operatingHours?: string;
  languages?: string[];
  acceptsReferrals?: boolean;
}

/** Organisation staff can update service info but not name/category/verification. */
export async function updateOwnProfile(orgId: string, actorId: string, data: OrgProfileInput) {
  const o = await prisma.supportOrganization.update({ where: { id: orgId }, data });
  await audit({ actorId, action: 'organization.profile_update', targetType: 'organization', targetId: orgId, metadata: Object.keys(data) });
  return publicView(o);
}

/** Staff of the caller's own organisation (names/emails only). Accounts are created by admins. */
export async function listOwnStaff(orgId: string) {
  const staff = await prisma.user.findMany({ where: { organizationId: orgId, deletedAt: null }, orderBy: { displayName: 'asc' } });
  return staff.map((u) => ({ id: u.id, displayName: u.displayName, email: u.email, isActive: u.isActive, lastLoginAt: u.lastLoginAt }));
}

export async function getOwnProfile(orgId: string) {
  return publicView(await prisma.supportOrganization.findUniqueOrThrow({ where: { id: orgId } }));
}

// ---------- Admin ----------
export async function adminListOrganizations() {
  const rows = await prisma.supportOrganization.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { referrals: true, staff: true } } },
  });
  return rows.map((o) => ({ ...publicView(o), referralCount: o._count.referrals, staffCount: o._count.staff, verifiedAt: o.verifiedAt }));
}

export interface OrgCreateInput {
  name: string;
  category: ServiceCategory;
  description: string;
  region: string;
  city: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  operatingHours: string;
  languages: string[];
  isDemo: boolean;
  addressPublic?: boolean;
  latitude?: number;
  longitude?: number;
  accessibilityInfo?: string;
  hoursVerified?: boolean;
}

export async function adminCreateOrganization(actorId: string, data: OrgCreateInput) {
  const o = await prisma.supportOrganization.create({ data: { ...data, verificationStatus: 'PENDING' } });
  await audit({ actorId, action: 'organization.create', targetType: 'organization', targetId: o.id });
  return publicView(o);
}

export async function adminSetVerification(actorId: string, id: string, status: VerificationStatus, reason?: string) {
  const existing = await prisma.supportOrganization.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Organisation not found');
  if (existing.isDemo && status === 'VERIFIED') {
    throw ApiError.badRequest('Demo records can never be marked verified. Create a record for the real organisation instead.');
  }
  const o = await prisma.supportOrganization.update({
    where: { id },
    data: { verificationStatus: status, verifiedAt: status === 'VERIFIED' ? new Date() : null },
  });
  await audit({ actorId, action: 'organization.verification', targetType: 'organization', targetId: id, reason, metadata: { status } });
  return publicView(o);
}
