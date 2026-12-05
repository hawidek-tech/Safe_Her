import crypto from 'node:crypto';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { sha256 } from '../utils/crypto.js';
import { audioStorageAvailable, secureStorage } from '../integrations/storage/index.js';
import { hasActiveConsent } from './consent.service.js';

export const ALLOWED_AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-m4a', 'audio/aac'];

/** Checks magic bytes so a renamed non-audio file is rejected even with a spoofed MIME type. */
function looksLikeAudio(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  const hex = buf.subarray(0, 12).toString('hex');
  const ascii = buf.subarray(0, 12).toString('latin1');
  return (
    hex.startsWith('1a45dfa3') || // WebM / Matroska
    ascii.startsWith('OggS') ||
    ascii.slice(4, 8) === 'ftyp' || // MP4 / M4A
    ascii.startsWith('ID3') ||
    hex.startsWith('fffb') || hex.startsWith('fff3') || hex.startsWith('fff2') || // MP3 frames
    hex.startsWith('fff1') || hex.startsWith('fff9') || // AAC ADTS
    (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE')
  );
}

export async function uploadAudio(userId: string, eventId: string, file: { buffer: Buffer; mimetype: string; size: number }, durationSec?: number) {
  if (!audioStorageAvailable) {
    throw new ApiError(503, 'AUDIO_UNAVAILABLE', 'Audio recording is not available on this server. Nothing was saved.');
  }
  if (!(await hasActiveConsent(userId, 'AUDIO_RECORDING'))) {
    throw ApiError.forbidden('Audio recording consent has not been given');
  }
  const event = await prisma.emergencyEvent.findFirst({ where: { id: eventId, userId } });
  if (!event) throw ApiError.notFound('Emergency event not found');
  const baseType = file.mimetype.split(';')[0].trim();
  if (!ALLOWED_AUDIO_TYPES.includes(baseType) || !looksLikeAudio(file.buffer)) {
    throw ApiError.badRequest('Only audio recordings can be uploaded');
  }
  if (file.size > env.AUDIO_MAX_BYTES) throw ApiError.badRequest('Recording is too large');

  const storageKey = crypto.randomUUID();
  await secureStorage.put(storageKey, file.buffer);
  const row = await prisma.audioEvidence.create({
    data: {
      eventId,
      userId,
      storageKey,
      mimeType: baseType,
      sizeBytes: file.size,
      durationSec: durationSec ?? null,
      sha256: sha256(file.buffer),
      retentionUntil: new Date(Date.now() + env.AUDIO_RETENTION_DAYS * 86400_000),
    },
  });
  return { id: row.id, sizeBytes: row.sizeBytes, mimeType: row.mimeType, retentionUntil: row.retentionUntil, sha256: row.sha256 };
}

export async function listAudio(userId: string) {
  return prisma.audioEvidence.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, eventId: true, mimeType: true, sizeBytes: true, durationSec: true, createdAt: true, retentionUntil: true, sha256: true },
  });
}

/** Only the owner can download. Admins and organisations have no access to recordings. */
export async function getAudio(userId: string, id: string) {
  const row = await prisma.audioEvidence.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw ApiError.notFound('Recording not found');
  return { data: await secureStorage.get(row.storageKey), mimeType: row.mimeType };
}

export async function deleteAudio(userId: string, id: string) {
  const row = await prisma.audioEvidence.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw ApiError.notFound('Recording not found');
  await secureStorage.remove(row.storageKey);
  await prisma.audioEvidence.update({ where: { id }, data: { deletedAt: new Date() } });
}

export async function deleteAllAudioFiles(userId: string) {
  const rows = await prisma.audioEvidence.findMany({ where: { userId, deletedAt: null } });
  for (const r of rows) await secureStorage.remove(r.storageKey);
}

/** Retention job: removes expired recordings (file + metadata marked deleted). */
export async function purgeExpiredAudio() {
  const expired = await prisma.audioEvidence.findMany({ where: { deletedAt: null, retentionUntil: { lt: new Date() } } });
  for (const r of expired) {
    await secureStorage.remove(r.storageKey);
    await prisma.audioEvidence.update({ where: { id: r.id }, data: { deletedAt: new Date() } });
  }
  return expired.length;
}
