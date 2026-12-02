import crypto from 'node:crypto';
import { env } from '../config/env.js';

const KEY = Buffer.from(env.DATA_ENCRYPTION_KEY, 'base64');
if (KEY.length !== 32) {
  throw new Error('DATA_ENCRYPTION_KEY must decode to exactly 32 bytes');
}
const VERSION = 'v1';

/** AES-256-GCM. Output: v1.<iv>.<tag>.<ciphertext> (base64url parts). */
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), ct.toString('base64url')].join('.');
}

export function decrypt(payload: string): string {
  const [version, ivB, tagB, ctB] = payload.split('.');
  if (version !== VERSION || !ivB || !tagB || ctB === undefined) throw new Error('Unsupported ciphertext');
  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(ivB, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ctB, 'base64url')), decipher.final()]).toString('utf8');
}

export const encryptOpt = (v?: string | null) => (v ? encrypt(v) : null);
export const decryptOpt = (v?: string | null) => (v ? decrypt(v) : null);

/** Encrypt a binary buffer (audio files). Layout: iv(12) | tag(16) | ciphertext */
export function encryptBuffer(buf: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const ct = Buffer.concat([cipher.update(buf), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]);
}

export function decryptBuffer(buf: Buffer): Buffer {
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]);
}

/** Keyed hash for lookups (phone numbers, IPs). */
export function lookupHash(value: string): string {
  return crypto.createHmac('sha256', env.HASH_PEPPER).update(value).digest('hex');
}

export const sha256 = (v: string | Buffer) => crypto.createHash('sha256').update(v).digest('hex');

export function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** Human-friendly code without ambiguous characters (0/O, 1/I). */
export function friendlyCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Normalise Ethiopian phone numbers to E.164 (+251...). Returns null if invalid. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  let n = digits;
  if (n.startsWith('00')) n = '+' + n.slice(2);
  if (/^0[79]\d{8}$/.test(n)) n = '+251' + n.slice(1);
  if (/^[79]\d{8}$/.test(n)) n = '+251' + n;
  if (/^251\d{9}$/.test(n)) n = '+' + n;
  if (/^\+\d{8,15}$/.test(n)) return n;
  return null;
}

export function maskPhone(e164: string): string {
  return e164.length > 6 ? `${e164.slice(0, 4)} ••• ${e164.slice(-3)}` : '•••';
}
