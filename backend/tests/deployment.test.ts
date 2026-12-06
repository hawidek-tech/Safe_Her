/** Deployment safeguards (Render free tier has no persistent disk). Fictional data only. */

import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getApp } from './helpers.js';
import { createSecureStorage } from '../src/integrations/storage/index.js';

describe('audio storage modes', () => {
  it('disabled mode refuses to write evidence with an honest 503 (never silently lost)', async () => {
    const storage = createSecureStorage('disabled');

    await expect(
      storage.put('abc-123', Buffer.from('fictional')),
    ).rejects.toMatchObject({
      status: 503,
      code: 'AUDIO_UNAVAILABLE',
    });

    await expect(
      storage.get('abc-123'),
    ).rejects.toMatchObject({
      status: 404,
    });

    await expect(
      storage.remove('abc-123'),
    ).resolves.toBeUndefined();
  });

  it('local mode still encrypts and round-trips (development / persistent disk)', async () => {
    const storage = createSecureStorage('local');
    const key = `deploy-test-${Date.now()}`;

    await storage.put(key, Buffer.from('fictional audio bytes'));

    expect(
      (await storage.get(key)).toString(),
    ).toBe('fictional audio bytes');

    await storage.remove(key);
  });

  // Runs against a real S3 API only when S3_TEST_* variables are configured.
  const s3Config = process.env.S3_TEST_ENDPOINT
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

  it.skipIf(!s3Config)(
    's3 mode stores only ciphertext, round-trips, reports missing keys as 404 and deletes',
    async () => {
      const { S3Client, GetObjectCommand } = await import(
        '@aws-sdk/client-s3'
      );

      const storage = createSecureStorage('s3', s3Config!);
      const key = `deploy-test-${Date.now()}`;
      const plain = Buffer.from('fictional audio bytes for s3');

      await storage.put(key, plain);

      const client = new S3Client({
        region: s3Config!.region,
        endpoint: s3Config!.endpoint,
        forcePathStyle: true,
        credentials: {
          accessKeyId: s3Config!.accessKeyId,
          secretAccessKey: s3Config!.secretAccessKey,
        },
      });

      const raw = await client.send(
        new GetObjectCommand({
          Bucket: s3Config!.bucket,
          Key: `test-audio/${key}.enc`,
        }),
      );

      const stored = Buffer.from(
        await raw.Body!.transformToByteArray(),
      );

      expect(stored.includes(plain)).toBe(false);
      expect((await storage.get(key)).equals(plain)).toBe(true);

      await storage.remove(key);

      await expect(
        storage.get(key),
      ).rejects.toMatchObject({
        status: 404,
      });

      await expect(
        storage.remove(key),
      ).resolves.toBeUndefined();
    },
  );

  it('public system status tells the UI whether audio can be stored', async () => {
    const response = await request(getApp()).get('/api/system/status');

    expect(response.status).toBe(200);
    expect(typeof response.body.data.audioAvailable).toBe('boolean');
  });
});