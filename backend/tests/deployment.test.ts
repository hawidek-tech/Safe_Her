/** Deployment safeguards (Render free tier has no persistent disk). Fictional data only. */
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getApp } from './helpers.js';
import { createSecureStorage } from '../src/integrations/storage/index.js';

describe('audio storage modes', () => {
  it('disabled mode refuses to write evidence with an honest 503 (never silently lost)', async () => {
    const s = createSecureStorage('disabled');
    await expect(s.put('abc-123', Buffer.from('fictional'))).rejects.toMatchObject({ status: 503, code: 'AUDIO_UNAVAILABLE' });
    await expect(s.get('abc-123')).rejects.toMatchObject({ status: 404 });
    await expect(s.remove('abc-123')).resolves.toBeUndefined();
  });

  it('local mode still encrypts and round-trips (development / persistent disk)', async () => {
    const s = createSecureStorage('local');
    const key = `deploy-test-${Date.now()}`;
    await s.put(key, Buffer.from('fictional audio bytes'));
    expect((await s.get(key)).toString()).toBe('fictional audio bytes');
    await s.remove(key);
  });

  // Runs against a real S3 API (e.g. a local MinIO) only when S3_TEST_* variables are set; skipped otherwise.
  const s3t = process.env.S3_TEST_ENDPOINT
    ? {
        bucket: process.env.S3_TEST_BUCKET ?? 'safeher-test',
        region: 'us-east-1',
        endpoint: process.env.S3_TEST_ENDPOINT,
        accessKeyId: process.env.S3_TEST_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.S3_TEST_SECRET_ACCESS_KEY ?? '',
        forcePathStyle: true,
        prefix: 'test-audio/',
      }
    : null;
  it.skipIf(!s3t)('s3 mode stores only ciphertext, round-trips, reports missing keys as 404 and deletes', async () => {
    const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
    const s = createSecureStorage('s3', s3t!);
    const key = `deploy-test-${Date.now()}`;
    const plain = Buffer.from('fictional audio bytes for s3');
    await s.put(key, plain);
    const raw = await new S3Client({ region: s3t!.region, endpoint: s3t!.endpoint, forcePathStyle: true, credentials: { accessKeyId: s3t!.accessKeyId, secretAccessKey: s3t!.secretAccessKey } })
      .send(new GetObjectCommand({ Bucket: s3t!.bucket, Key: `test-audio/${key}.enc` }));
    const stored = Buffer.from(await raw.Body!.transformToByteArray());
    expect(stored.includes(plain)).toBe(false);
    expect((await s.get(key)).equals(plain)).toBe(true);
    await s.remove(key);
    await expect(s.get(key)).rejects.toMatchObject({ status: 404 });
    await expect(s.remove(key)).resolves.toBeUndefined();
  });

  it('public system status tells the UI whether audio can be stored', async () => {
    const res = await request(getApp()).get('/api/system/status');
    expect(res.status).toBe(200);
    expect(typeof res.body.data.audioAvailable).toBe('boolean');
  });
});
