import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { lookupHash } from '../utils/crypto.js';

/**
 * Duplicate-submission protection for report creation (offline drafts retry after a lost response).
 * Persistent since security audit P1: receipts live in the `SubmissionReceipt` table, so they survive restarts and
 * are shared by every API instance.
 *
 * - The client sends `Idempotency-Key` (random, created when the user confirms "Submit").
 * - Lookup id: HMAC-SHA256(HASH_PEPPER, "receipt:<scope>:<key>"). The raw key is never stored.
 * - The original response (including a one-time anonymous access key) is stored AES-256-GCM-encrypted under a key
 *   derived from BOTH the raw client key and the server pepper: a database dump alone cannot decrypt it, and
 *   nobody without the client's key can read it.
 * - Claiming the receipt (INSERT on the primary key), creating the report and storing the encrypted response happen in
 *   ONE transaction. A concurrent request with the same key — on any instance — waits on the primary-key lock, then
 *   gets a duplicate-key error and replays the committed receipt. If creation fails, the claim rolls back, so the
 *   same key can be retried.
 * - Receipts expire after RECEIPT_TTL_MS; expired ones are never replayed and are purged hourly. After expiry the
 *   key is treated as new (documented limitation).
 * - Errors in this path are logged by the global handler as codes only; keys and responses are never logged.
 */
export const RECEIPT_TTL_MS = 24 * 60 * 60 * 1000;
const KEY_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
const MAX_ATTEMPTS = 3;

export function parseIdempotencyKey(raw: string | undefined): string | null {
  if (raw === undefined || raw === '') return null;
  if (!KEY_PATTERN.test(raw)) throw new ApiError(400, 'BAD_REQUEST', 'Invalid Idempotency-Key');
  return raw;
}

const receiptId = (scope: string, raw: string) => lookupHash(`receipt:${scope}:${raw}`);
const aesKey = (raw: string) => crypto.createHmac('sha256', env.HASH_PEPPER).update(`receipt-enc:${raw}`).digest();

function seal(raw: string, value: unknown): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', aesKey(raw), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
function open<T>(raw: string, enc: string): T {
  const buf = Buffer.from(enc, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', aesKey(raw), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8')) as T;
}

async function readReceipt<T>(id: string, raw: string): Promise<T | null> {
  const r = await prisma.submissionReceipt.findUnique({ where: { keyHash: id } });
  if (!r || !r.responseEnc || r.expiresAt <= new Date()) return null;
  return open<T>(raw, r.responseEnc);
}

const isClaimConflict = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && (e.code === 'P2002' || e.code === 'P2034');

/**
 * Runs `create` at most once per (scope, key). `create` receives the transaction to write in (undefined when no
 * key was sent, preserving the previous behaviour). Returns `{ value, replayed }`.
 */
export async function once<T>(
  scope: string,
  key: string | null,
  create: (tx?: Prisma.TransactionClient) => Promise<T>,
): Promise<{ value: T; replayed: boolean }> {
  if (!key) return { value: await create(), replayed: false };
  const id = receiptId(scope, key);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const existing = await readReceipt<T>(id, key);
    if (existing !== null) return { value: existing, replayed: true };
    // Remove an expired receipt for this key outside the transaction (no long-held gap locks).
    await prisma.submissionReceipt.deleteMany({ where: { keyHash: id, expiresAt: { lte: new Date() } } });
    try {
      const value = await prisma.$transaction(
        async (tx) => {
          await tx.submissionReceipt.create({ data: { keyHash: id, expiresAt: new Date(Date.now() + RECEIPT_TTL_MS) } });
          const v = await create(tx);
          await tx.submissionReceipt.update({ where: { keyHash: id }, data: { responseEnc: seal(key, v) } });
          return v;
        },
        { timeout: 15_000, maxWait: 10_000 },
      );
      return { value, replayed: false };
    } catch (e) {
      // Another request (possibly on another instance) claimed this key first: replay its committed result.
      if (!isClaimConflict(e)) throw e;
    }
  }
  const final = await readReceipt<T>(id, key);
  if (final !== null) return { value: final, replayed: true };
  throw new ApiError(409, 'IN_PROGRESS', 'This report is still being processed. Please try again in a moment.');
}

/** Hourly retention: delete expired receipts. */
export async function purgeExpiredReceipts(): Promise<number> {
  const res = await prisma.submissionReceipt.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  return res.count;
}
