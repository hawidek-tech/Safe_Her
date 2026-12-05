import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { decryptBuffer, encryptBuffer } from '../../utils/crypto.js';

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

export const secureStorage: SecureStorage = new LocalEncryptedStorage();
