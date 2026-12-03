import bcrypt from 'bcryptjs';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { encrypt, lookupHash, normalizePhone, maskPhone, decryptOpt } from '../utils/crypto.js';
import { signSessionToken } from '../middleware/auth.js';
import { recordConsent } from './consent.service.js';
import { audit } from './audit.service.js';
import { deleteAllAudioFiles } from './audio.service.js';
import { disconnectSession, disconnectUser } from '../realtime/socket.js';

const BCRYPT_ROUNDS = 12;
// Pre-computed hash used to equalise timing when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', BCRYPT_ROUNDS);

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
  phone?: string;
  preferredLanguage: string;
  acceptTerms: true;
}

export async function register(input: RegisterInput) {
  const email = input.email.toLowerCase().trim();
  let phoneEnc: string | null = null;
  let phoneHash: string | null = null;
  if (input.phone) {
    const phone = normalizePhone(input.phone);
    if (!phone) throw ApiError.badRequest('Please enter a valid phone number');
    phoneEnc = encrypt(phone);
    phoneHash = lookupHash(phone);
    if (await prisma.user.findUnique({ where: { phoneHash } })) {
      throw ApiError.conflict('An account with this phone number already exists');
    }
  }
  if (await prisma.user.findUnique({ where: { email } })) {
    throw ApiError.conflict('An account with this email already exists');
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'SURVIVOR' } });
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email,
        passwordHash,
        displayName: input.displayName.trim(),
        phoneEnc,
        phoneHash,
        preferredLanguage: input.preferredLanguage,
        roleId: role.id,
        deviceSettings: { create: {} },
        voiceSettings: { create: {} },
      },
    });
    await recordConsent(u.id, 'TERMS_PRIVACY', true, { tx });
    return u;
  });
  return user;
}

export async function login(emailRaw: string, password: string, userAgent?: string) {
  const email = emailRaw.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid || !user.isActive || user.deletedAt) {
    // Same message for every failure mode: do not reveal whether an email is registered.
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      expiresAt: new Date(Date.now() + env.SESSION_TTL_HOURS * 3600_000),
      userAgent: userAgent?.slice(0, 255),
    },
  });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  if (user.role.name === 'ADMIN') {
    await audit({ actorId: user.id, action: 'auth.admin_login', targetType: 'session', targetId: session.id });
  }
  return { token: signSessionToken(session.id, user.id), session, user };
}

export async function logout(sessionId: string) {
  await prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
  disconnectSession(sessionId);
}

export async function getProfile(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { role: true, organization: { select: { id: true, name: true, isDemo: true, verificationStatus: true } } },
  });
  const phone = decryptOpt(u.phoneEnc);
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    phoneMasked: phone ? maskPhone(phone) : null,
    hasPhone: !!phone,
    preferredLanguage: u.preferredLanguage,
    role: u.role.name,
    permissions: u.role.permissions as string[],
    organization: u.organization,
    createdAt: u.createdAt,
  };
}

export async function updateProfile(userId: string, data: { displayName?: string; preferredLanguage?: string; phone?: string | null }) {
  const update: Record<string, unknown> = {};
  if (data.displayName) update.displayName = data.displayName.trim();
  if (data.preferredLanguage) update.preferredLanguage = data.preferredLanguage;
  if (data.phone === null || data.phone === '') {
    update.phoneEnc = null;
    update.phoneHash = null;
  } else if (data.phone) {
    const phone = normalizePhone(data.phone);
    if (!phone) throw ApiError.badRequest('Please enter a valid phone number');
    const phoneHash = lookupHash(phone);
    const other = await prisma.user.findUnique({ where: { phoneHash } });
    if (other && other.id !== userId) throw ApiError.conflict('This phone number is linked to another account');
    update.phoneEnc = encrypt(phone);
    update.phoneHash = phoneHash;
  }
  await prisma.user.update({ where: { id: userId }, data: update });
  return getProfile(userId);
}

export async function changePassword(userId: string, current: string, next: string, keepSessionId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(current, u.passwordHash))) throw ApiError.badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(next, BCRYPT_ROUNDS) } });
  // Sign out every other device.
  await prisma.session.updateMany({
    where: { userId, revokedAt: null, NOT: { id: keepSessionId } },
    data: { revokedAt: new Date() },
  });
  disconnectUser(userId); // the current device reconnects with its still-valid session
}

/**
 * Account deletion: personal data is removed (cascade) and anonymous reports remain
 * unlinked. Linked reports are detached (userId set null) so aggregate statistics
 * stay accurate without identifying anyone.
 */
export async function deleteAccount(userId: string, password: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(password, u.passwordHash))) throw ApiError.badRequest('Password is incorrect');
  await deleteAllAudioFiles(userId);
  await prisma.user.delete({ where: { id: userId } });
  disconnectUser(userId);
  await audit({ actorId: null, action: 'user.self_delete', targetType: 'user', targetId: null });
}
