import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../../config/env.js';
import { decryptBuffer, encryptBuffer } from '../../utils/crypto.js';
import { ApiError } from '../../utils/http.js';

/**
 * Secure file storage abstraction. Every implementation encrypts each file with AES-256-GCM
 * before it leaves the process (local disk or a private S3-compatible bucket).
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

export interface S3StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  prefix: string;
}

/**
 * Private S3-compatible bucket (AWS S3, Cloudflare R2, MinIO…). Objects are encrypted with AES-256-GCM by this
 * server BEFORE upload, so the provider only ever holds ciphertext. The bucket must deny public access.
 */
export class S3EncryptedStorage implements SecureStorage {
  private client: S3Client;
  constructor(private cfg: S3StorageConfig) {
    this.client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      forcePathStyle: cfg.forcePathStyle,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
    });
  }
  private object(key: string) {
    if (!/^[a-zA-Z0-9-]+$/.test(key)) throw new Error('Invalid storage key');
    return `${this.cfg.prefix}${key}.enc`;
  }
  async put(key: string, data: Buffer) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.cfg.bucket, Key: this.object(key), Body: encryptBuffer(data), ContentType: 'application/octet-stream' }),
    );
  }
  async get(key: string) {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: this.object(key) }));
      if (!res.Body) throw ApiError.notFound('Recording not available');
      return decryptBuffer(Buffer.from(await res.Body.transformToByteArray()));
    } catch (e) {
      if (e instanceof NoSuchKey) throw ApiError.notFound('Recording not available');
      throw e;
    }
  }
  async remove(key: string) {
    // DeleteObject succeeds for a missing key, matching the local `force: true` behaviour.
    await this.client.send(new DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: this.object(key) }));
  }
}

export function createSecureStorage(mode: 'local' | 's3' | 'disabled', s3?: S3StorageConfig): SecureStorage {
  if (mode === 'disabled') return new DisabledStorage();
  if (mode === 's3') {
    if (!s3) throw new Error('S3 storage selected without configuration');
    return new S3EncryptedStorage(s3);
  }
  return new LocalEncryptedStorage();
}

const s3Config = (): S3StorageConfig | undefined =>
  env.AUDIO_STORAGE_MODE === 's3'
    ? {
        bucket: env.S3_BUCKET!,
        region: env.S3_REGION,
        endpoint: env.S3_ENDPOINT,
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
        prefix: env.S3_PREFIX,
      }
    : undefined;
export const audioStorageAvailable = env.AUDIO_STORAGE_MODE !== 'disabled';
export const secureStorage: SecureStorage = createSecureStorage(env.AUDIO_STORAGE_MODE, s3Config());
