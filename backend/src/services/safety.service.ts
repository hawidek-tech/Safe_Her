import type { CallbackStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { isDemo } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { decrypt, encrypt, lookupHash, maskPhone, normalizePhone } from '../utils/crypto.js';
import { audit } from './audit.service.js';
import { emitToAdmins } from '../realtime/socket.js';

// ---------------------------------------------------------------- safety plan

export interface SafetyPlanContent {
  safePlaces: string[];
  importantDocuments: string[];
  codeWord: string;
  communication: string;
  emergencySteps: string;
  followUp: string;
  notes: string;
}

const EMPTY_PLAN: SafetyPlanContent = { safePlaces: [], importantDocuments: [], codeWord: '', communication: '', emergencySteps: '', followUp: '', notes: '' };

/** Safety plans are private to the survivor and stored as one encrypted document. */
export async function getSafetyPlan(userId: string) {
  const row = await prisma.safetyPlan.findUnique({ where: { userId } });
  if (!row) return { plan: EMPTY_PLAN, updatedAt: null };
  return { plan: { ...EMPTY_PLAN, ...(JSON.parse(decrypt(row.contentEnc)) as Partial<SafetyPlanContent>) }, updatedAt: row.updatedAt };
}

export async function saveSafetyPlan(userId: string, plan: SafetyPlanContent) {
  const contentEnc = encrypt(JSON.stringify(plan));
  const row = await prisma.safetyPlan.upsert({ where: { userId }, create: { userId, contentEnc }, update: { contentEnc } });
  return { plan, updatedAt: row.updatedAt };
}

export async function deleteSafetyPlan(userId: string) {
  await prisma.safetyPlan.deleteMany({ where: { userId } });
}

// ---------------------------------------------------------------- callbacks

/**
 * Callback requests from keypad phones (USSD/SMS/IVR) or the web. Only the phone number is kept
 * (encrypted). Duplicate pending requests from the same number within 30 minutes are merged.
 */
export async function requestCallback(input: { phone: string; language: string; topic: 'EMERGENCY' | 'SUPPORT' | 'REPORT'; channel: 'USSD' | 'SMS' | 'IVR' | 'WEB' }) {
  const phone = normalizePhone(input.phone);
  if (!phone) throw ApiError.badRequest('Invalid phone number');
  const phoneHash = lookupHash(phone);
  const existing = await prisma.callbackRequest.findFirst({
    where: { phoneHash, status: 'PENDING', createdAt: { gt: new Date(Date.now() - 30 * 60_000) } },
  });
  if (existing) return { id: existing.id, duplicate: true };
  const row = await prisma.callbackRequest.create({
    data: { phoneEnc: encrypt(phone), phoneHash, language: input.language, topic: input.topic, channel: input.channel, isSimulated: isDemo },
  });
  emitToAdmins('callback:new', { id: row.id });
  return { id: row.id, duplicate: false };
}

export async function listCallbacks(params: { status?: CallbackStatus; page: number; pageSize: number }) {
  const where = params.status ? { status: params.status } : {};
  const [rows, total] = await Promise.all([
    prisma.callbackRequest.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (params.page - 1) * params.pageSize, take: params.pageSize }),
    prisma.callbackRequest.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id,
      phoneMasked: maskPhone(decrypt(r.phoneEnc)),
      language: r.language,
      topic: r.topic,
      channel: r.channel,
      status: r.status,
      isSimulated: r.isSimulated,
      createdAt: r.createdAt,
    })),
    total,
  };
}

/** Revealing the full number to call back is an audited action. */
export async function revealCallbackPhone(actorId: string, id: string) {
  const r = await prisma.callbackRequest.findUnique({ where: { id } });
  if (!r) throw ApiError.notFound('Callback request not found');
  await audit({ actorId, action: 'callback.reveal_phone', targetType: 'callback_request', targetId: id });
  return { phone: decrypt(r.phoneEnc) };
}

export async function updateCallback(actorId: string, id: string, status: CallbackStatus) {
  const r = await prisma.callbackRequest.update({ where: { id }, data: { status, handledById: actorId } });
  await audit({ actorId, action: 'callback.status_update', targetType: 'callback_request', targetId: id, metadata: { status } });
  return { id: r.id, status: r.status };
}
