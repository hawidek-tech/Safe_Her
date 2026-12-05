import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { decryptBuffer, encryptBuffer } from '../../utils/crypto.js';
import { ApiError } from '../../utils/http.js';

/**
 * Secure file storage abstraction. The local implementation encrypts every file with
 * AES-256-GCM before it touches disk. For production, implement the same interface over
 * S3-compatible storage with server-side encryption + bucket policies denying public access.
 */
export interface SecureStorage {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

class LocalEncryptedStorage implements SecureStorage {
  private dir = path.resolve(env.AUDIO_STORAGE_DIR);
  private file(key: string) {
    if (!/^[a-zA-Z0-9-]+$/.test(key)) throw new Error('Invalid storage key');
    return path.join(this.dir, `${key}.enc`);
  }
  async put(key: string, data: Buffer) {
    await fs.mkdir(this.dir, { recursive: true, mode: 0o700 });
    await fs.writeFile(this.file(key), encryptBuffer(data), { mode: 0o600 });
  }
  async get(key: string) {
    return decryptBuffer(await fs.readFile(this.file(key)));
  }
  async remove(key: string) {
    await fs.rm(this.file(key), { force: true });
  }
}

/**
 * Used when the server has no persistent storage (AUDIO_STORAGE_MODE=disabled). Evidence must never be written to
 * a disk that is wiped on the next deploy, so writes are refused with an honest error instead.
 */
class DisabledStorage implements SecureStorage {
  async put(): Promise<void> {
    throw new ApiError(503, 'AUDIO_UNAVAILABLE', 'Audio recording is not available on this server. Nothing was saved.');
  }
  async get(): Promise<Buffer> {
    throw ApiError.notFound('Recording not available');
  }
  async remove() {
    /* nothing stored */
  }
}

export function createSecureStorage(mode: 'local' | 'disabled'): SecureStorage {
  return mode === 'disabled' ? new DisabledStorage() : new LocalEncryptedStorage();
}
export const audioStorageAvailable = env.AUDIO_STORAGE_MODE !== 'disabled';
export const secureStorage: SecureStorage = createSecureStorage(env.AUDIO_STORAGE_MODE);
