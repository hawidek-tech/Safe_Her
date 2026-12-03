import crypto from 'node:crypto';
import type { ContactChannel } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { ApiError } from '../utils/http.js';
import { decrypt, encrypt, maskPhone, normalizePhone, sha256 } from '../utils/crypto.js';
import { smsAdapter } from '../integrations/sms/index.js';
import { isProd } from '../config/env.js';

export const MAX_CONTACTS = 5;
export const MAX_CODE_ATTEMPTS = 5;

export interface ContactInput {
  name: string;
  phone: string;
  relationship?: string;
  channels: ContactChannel[];
  canReceiveLocation: boolean;
  isActive?: boolean;
}

function present(c: Awaited<ReturnType<typeof prisma.emergencyContact.findFirstOrThrow>>) {
  const phone = decrypt(c.phoneEnc);
  return {
    id: c.id,
    name: decrypt(c.nameEnc),
    phone,
    phoneMasked: maskPhone(phone),
    relationship: c.relationship,
    channels: c.channels as ContactChannel[],
    canReceiveLocation: c.canReceiveLocation,
    isActive: c.isActive,
    verified: !!c.verifiedAt,
    hasDevice: !!c.pushToken,
    createdAt: c.createdAt,
  };
}

export async function listContacts(userId: string) {
  const rows = await prisma.emergencyContact.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  return rows.map(present);
}

async function owned(userId: string, id: string) {
  const c = await prisma.emergencyContact.findFirst({ where: { id, userId } });
  if (!c) throw ApiError.notFound('Contact not found');
  return c;
}

export async function createContact(userId: string, input: ContactInput) {
  const count = await prisma.emergencyContact.count({ where: { userId } });
  if (count >= MAX_CONTACTS) throw ApiError.badRequest(`You can add up to ${MAX_CONTACTS} trusted contacts`);
  const phone = normalizePhone(input.phone);
  if (!phone) throw ApiError.badRequest('Please enter a valid phone number');
  const c = await prisma.emergencyContact.create({
    data: {
      userId,
      nameEnc: encrypt(input.name.trim()),
      phoneEnc: encrypt(phone),
      relationship: input.relationship?.trim() || null,
      channels: input.channels,
      canReceiveLocation: input.canReceiveLocation,
    },
  });
  return present(c);
}

export async function updateContact(userId: string, id: string, input: Partial<ContactInput>) {
  const existing = await owned(userId, id);
  const data: Record<string, unknown> = {};
  if (input.name) data.nameEnc = encrypt(input.name.trim());
  if (input.phone) {
    const phone = normalizePhone(input.phone);
    if (!phone) throw ApiError.badRequest('Please enter a valid phone number');
    if (phone !== decrypt(existing.phoneEnc)) {
      data.phoneEnc = encrypt(phone);
      data.verifiedAt = null; // a new number must be re-verified
    }
  }
  if (input.relationship !== undefined) data.relationship = input.relationship?.trim() || null;
  if (input.channels) data.channels = input.channels;
  if (input.canReceiveLocation !== undefined) data.canReceiveLocation = input.canReceiveLocation;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  const c = await prisma.emergencyContact.update({ where: { id }, data });
  return present(c);
}

export async function deleteContact(userId: string, id: string) {
  await owned(userId, id);
  await prisma.emergencyContact.delete({ where: { id } });
}

/**
 * Sends a neutral verification code by SMS. The text deliberately does not mention
 * violence or emergencies, in case the phone is seen by someone else.
 */
export async function startVerification(userId: string, id: string) {
  const c = await owned(userId, id);
  const code = crypto.randomInt(100000, 999999).toString();
  await prisma.emergencyContact.update({
    where: { id },
    data: { verificationCodeHash: sha256(code), verificationExpiresAt: new Date(Date.now() + 15 * 60_000), verificationAttempts: 0 },
  });
  const result = await smsAdapter.send(
    decrypt(c.phoneEnc),
    `SafeHer code: ${code}. Share it only with the person who asked you for it.`,
  );
  if (result.status === 'FAILED') throw new ApiError(502, 'SMS_FAILED', 'We could not send the code. Please try again later.');
  return {
    simulated: smsAdapter.simulated,
    // Only exposed when SMS is simulated and not in production, so the flow can be demonstrated.
    ...(smsAdapter.simulated && !isProd ? { simulatedCode: code } : {}),
  };
}

export async function confirmVerification(userId: string, id: string, code: string) {
  const c = await owned(userId, id);
  if (c.verificationAttempts >= MAX_CODE_ATTEMPTS) throw ApiError.badRequest('Too many wrong codes. Please send a new code.');
  if (!c.verificationCodeHash || !c.verificationExpiresAt || c.verificationExpiresAt < new Date()) {
    throw ApiError.badRequest('The code has expired. Please send a new one.');
  }
  if (c.verificationAttempts >= MAX_CODE_ATTEMPTS) {
    throw ApiError.badRequest('Too many wrong codes. Please send a new code.');
  }
  if (sha256(code) !== c.verificationCodeHash) {
    const attempts = c.verificationAttempts + 1;
    // After the last allowed attempt the code is invalidated; a new one must be requested.
    await prisma.emergencyContact.update({
      where: { id },
      data: attempts >= MAX_CODE_ATTEMPTS ? { verificationAttempts: attempts, verificationCodeHash: null } : { verificationAttempts: attempts },
    });
    throw ApiError.badRequest(attempts >= MAX_CODE_ATTEMPTS ? 'Too many wrong codes. Please send a new code.' : 'That code is not correct');
  }
  const updated = await prisma.emergencyContact.update({
    where: { id },
    data: { verifiedAt: new Date(), verificationCodeHash: null, verificationExpiresAt: null, verificationAttempts: 0 },
  });
  return present(updated);
}
