/**
 * Encrypted report drafts and the offline submission queue (one draft per owner: the public form or one account).
 *
 * Security model (also documented in docs/security/PRIVACY_MODEL.md):
 * - Content is encrypted with AES-256-GCM. The key is a NON-EXTRACTABLE Web Crypto key kept in IndexedDB, so page
 *   scripts can use it but cannot read or export it. Nothing is ever written to localStorage.
 * - This protects against reading storage as plain text (devtools, backups, sync tools). It does NOT protect against
 *   someone who can use this browser profile and open SafeHer: they could see a draft. The UI says so.
 * - Drafts expire DRAFT_TTL_DAYS after their last change and are purged on load.
 * - A draft is only sent after the user presses Submit. That moment creates an idempotency key that is reused on every
 *   retry, so a retry after a lost response returns the original result instead of creating a duplicate.
 * - After a successful send the report content is removed immediately; only the one-time reference code/key is kept
 *   (encrypted) until the user confirms they have written it down.
 */
import { toApiError } from '../services/api';

export type DraftStatus = 'draft' | 'queued' | 'sending' | 'submitted' | 'failed';
export interface DraftState<F, R> {
  status: DraftStatus;
  fields: F | null;
  step: number;
  result: R | null;
  /** A send was attempted at least once with the current idempotency key (outcome may be unknown). */
  attempted: boolean;
  /** Failed with a definitive server rejection: the user may edit and submit again (with a new key). */
  editable: boolean;
  error: string | null;
  updatedAt: number;
}

export const DRAFT_TTL_DAYS = 7;
const TTL = DRAFT_TTL_DAYS * 86400_000;

// ---------------- storage backend (IndexedDB; replaceable in tests) ----------------
export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

function idbBackend(): KV | null {
  if (typeof indexedDB === 'undefined') return null;
  let dbp: Promise<IDBDatabase> | null = null;
  const db = () =>
    (dbp ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('sh_secure', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
    const d = await db();
    return new Promise<T>((resolve, reject) => {
      const tx = d.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    put: (k, v) => run('readwrite', (s) => s.put(v, k)),
    del: (k) => run('readwrite', (s) => s.delete(k)),
    keys: async () => (await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())).map(String),
  };
}

let backend: KV | null | undefined;
const kv = () => (backend === undefined ? (backend = idbBackend()) : backend);
/** Tests only: swap the storage backend (null = drafts unavailable). */
export const _setBackend = (b: KV | null) => { backend = b; keyPromise = null; };

// ---------------- crypto ----------------
let keyPromise: Promise<CryptoKey> | null = null;
async function deviceKey(store: KV): Promise<CryptoKey> {
  keyPromise ??= (async () => {
    const existing = await store.get<CryptoKey>('key');
    if (existing) return existing;
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await store.put('key', k);
    return k;
  })();
  return keyPromise;
}

/**
 * Only iv, ciphertext and timestamps are stored in clear. The idempotency key lives INSIDE the ciphertext
 * (security audit F3: a plain key could be replayed to the server to recover an anonymous report's access key).
 * `idemKey` on the record is read only for drafts saved by the earlier format, and is dropped on the next write.
 */
interface Sealed { iv: Uint8Array<ArrayBuffer>; ct: ArrayBuffer; idemKey?: string | null; updatedAt: number; expiresAt: number }
type Stored<F, R> = DraftState<F, R> & { idemKey?: string | null };

async function seal(store: KV, value: unknown): Promise<{ iv: Uint8Array<ArrayBuffer>; ct: ArrayBuffer }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deviceKey(store), new TextEncoder().encode(JSON.stringify(value)));
  return { iv, ct };
}
async function unseal<T>(store: KV, rec: Sealed): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, await deviceKey(store), rec.ct);
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

export function newIdempotencyKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ---------------- in-memory fallback (no IndexedDB): nothing persists, duplicates still prevented ----------------
const memory = new Map<string, { state: DraftState<unknown, unknown>; idemKey: string | null }>();

const recKey = (owner: string) => `draft:${owner}`;

export const draftsPersistent = () => kv() !== null;

export async function readDraft<F, R>(owner: string): Promise<(DraftState<F, R> & { idemKey: string | null }) | null> {
  const store = kv();
  if (!store) {
    const m = memory.get(owner);
    return m ? { ...(m.state as DraftState<F, R>), idemKey: m.idemKey } : null;
  }
  const rec = await store.get<Sealed>(recKey(owner));
  if (!rec) return null;
  if (rec.expiresAt <= Date.now()) {
    await store.del(recKey(owner));
    return null;
  }
  try {
    const st = await unseal<Stored<F, R>>(store, rec);
    return { ...st, idemKey: st.idemKey ?? rec.idemKey ?? null };
  } catch {
    // Key lost or data corrupted: it can never be read, so remove it.
    await store.del(recKey(owner));
    return null;
  }
}

export async function writeDraft<F, R>(owner: string, state: DraftState<F, R>, idemKey: string | null): Promise<void> {
  const store = kv();
  const s = { ...state, updatedAt: Date.now() };
  if (!store) {
    memory.set(owner, { state: s, idemKey });
    return;
  }
  const { iv, ct } = await seal(store, { ...s, idemKey } satisfies Stored<F, R>);
  await store.put(recKey(owner), { iv, ct, updatedAt: s.updatedAt, expiresAt: s.updatedAt + TTL } satisfies Sealed);
}

export async function deleteDraft(owner: string): Promise<void> {
  memory.delete(owner);
  await kv()?.del(recKey(owner));
}

/** Removes every expired draft (run on load). */
export async function purgeExpired(): Promise<void> {
  const store = kv();
  if (!store) return;
  const now = Date.now();
  for (const k of await store.keys()) {
    if (!k.startsWith('draft:')) continue;
    const rec = await store.get<Sealed>(k);
    if (rec && rec.expiresAt <= now) await store.del(k);
  }
}

// ---------------- submission ----------------
const inFlight = new Set<string>();

/** The user pressed Submit: freeze the content and attach an idempotency key (kept across retries). */
export async function queueSubmission<F, R>(owner: string, fields: F): Promise<void> {
  const current = await readDraft<F, R>(owner);
  // Re-use the key if this exact submission was already queued (e.g. double click).
  const keepKey = current && ['queued', 'sending'].includes(current.status) ? current.idemKey : null;
  await writeDraft<F, R>(owner, { status: 'queued', fields, step: current?.step ?? 0, result: null, attempted: current?.attempted ?? false, editable: false, error: null, updatedAt: 0 }, keepKey ?? newIdempotencyKey());
}

/**
 * Sends a queued (or retryable failed) submission. Never sends a plain draft.
 * Network failure → back to "queued" (outcome unknown; the same key makes the retry safe).
 */
export async function sendQueued<F, R>(owner: string, send: (fields: F, idempotencyKey: string) => Promise<R>): Promise<(DraftState<F, R> & { idemKey: string | null }) | null> {
  if (inFlight.has(owner)) return null;
  inFlight.add(owner);
  try {
    const run = async () => {
      const d = await readDraft<F, R>(owner);
      if (!d || !d.fields || !d.idemKey || !['queued', 'sending', 'failed'].includes(d.status) || (d.status === 'failed' && d.editable)) return d;
      const key = d.idemKey;
      await writeDraft<F, R>(owner, { ...d, status: 'sending', attempted: true, error: null }, key);
      try {
        const result = await send(d.fields, key);
        // Success: drop the report content from the device; keep only the one-time result until acknowledged.
        const done: DraftState<F, R> = { status: 'submitted', fields: null, step: 0, result, attempted: true, editable: false, error: null, updatedAt: 0 };
        await writeDraft<F, R>(owner, done, null);
        return { ...done, idemKey: null };
      } catch (e) {
        const err = toApiError(e);
        if (err.code === 'NETWORK') {
          await writeDraft<F, R>(owner, { ...d, status: 'queued', attempted: true, error: null }, key);
        } else {
          // 4xx (except auth/rate limit) = definitively rejected, nothing was created: the user may edit.
          const editable = !!err.status && err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status);
          await writeDraft<F, R>(owner, { ...d, status: 'failed', attempted: true, editable, error: err.message }, editable ? null : key);
        }
        return readDraft<F, R>(owner);
      }
    };
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    // Web Locks keep two open tabs from sending the same draft at the same moment.
    return locks ? await locks.request(`sh-report-${owner}`, run) : await run();
  } finally {
    inFlight.delete(owner);
  }
}

/** True while a confirmed submission is pending: its content is frozen and the form is hidden. */
export const isLocked = (status?: DraftStatus) => status === 'queued' || status === 'sending' || (status === 'failed');
