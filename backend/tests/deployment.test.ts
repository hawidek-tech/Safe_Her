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

  it('public system status tells the UI whether audio can be stored', async () => {
    const res = await request(getApp()).get('/api/system/status');
    expect(res.status).toBe(200);
    expect(typeof res.body.data.audioAvailable).toBe('boolean');
  });
});
