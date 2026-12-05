import { describe, expect, it } from 'vitest';
import { as, newSurvivor } from './helpers.js';
import { prisma } from '../src/db/prisma.js';
import { decrypt } from '../src/utils/crypto.js';

const voice = (c: Awaited<ReturnType<typeof newSurvivor>>, body: object) => c.patch('/api/settings/voice', body);
const detail = (res: { body: { error?: { details?: { path: string; message: string }[] } } }, path: string) =>
  res.body.error?.details?.find((d) => d.path === path)?.message;

describe('SafeWord (voice activation) validation', () => {
  it('empty phrase clears the saved phrase and turns activation off', async () => {
    const c = await newSurvivor();
    await voice(c, { phrase: 'blue umbrella' });
    await voice(c, { enabled: true });
    const res = await voice(c, { phrase: '   ' });
    expect(res.status).toBe(200);
    expect(res.body.data.voice.phrase).toBeNull();
    expect(res.body.data.voice.enabled).toBe(false);
  });

  it('accepts a one-word phrase (minimum changed from 2 to 1 word) and allows enabling with it', async () => {
    const c = await newSurvivor();
    const res = await voice(c, { phrase: 'Umbrella' });
    expect(res.status).toBe(200);
    expect(res.body.data.voice.phrase).toBe('umbrella');
    expect((await voice(c, { enabled: true })).body.data.voice.enabled).toBe(true);
  });

  it('accepts a two-word phrase', async () => {
    const c = await newSurvivor();
    const res = await voice(c, { phrase: 'Blue Umbrella' });
    expect(res.status).toBe(200);
    expect(res.body.data.voice.phrase).toBe('blue umbrella');
  });

  it('normalises leading, trailing and repeated spaces before validating and storing', async () => {
    const c = await newSurvivor();
    const res = await voice(c, { phrase: '   blue \t   umbrella   ' });
    expect(res.status).toBe(200);
    expect(res.body.data.voice.phrase).toBe('blue umbrella');
    // Surrounding spaces around one word are trimmed; one word is valid
    const one = await voice(c, { phrase: '   umbrella    ' });
    expect(one.status).toBe(200);
    expect(one.body.data.voice.phrase).toBe('umbrella');
  });

  it('enforces the 60-character maximum after normalisation', async () => {
    const c = await newSurvivor();
    const sixty = `${'a'.repeat(29)} ${'b'.repeat(30)}`; // 60 chars
    expect((await voice(c, { phrase: sixty })).status).toBe(200);
    const tooLong = await voice(c, { phrase: `${sixty}c` }); // 61 chars
    expect(tooLong.status).toBe(400);
    expect(detail(tooLong, 'phrase')).toMatch(/at most 60 characters/);
    // Extra spaces that collapse back under the limit are accepted
    expect((await voice(c, { phrase: `${'a'.repeat(29)}          ${'b'.repeat(30)}` })).status).toBe(200);
  });

  it('rejects an unsupported recognition language', async () => {
    const c = await newSurvivor();
    const res = await voice(c, { language: 'fr-FR' });
    expect(res.status).toBe(400);
    expect(detail(res, 'language')).toMatch(/not supported/);
    expect((await voice(c, { language: 'am-ET' })).body.data.voice.language).toBe('am-ET');
  });

  it('refuses to enable voice activation without a valid saved phrase', async () => {
    const c = await newSurvivor();
    const res = await voice(c, { enabled: true });
    expect(res.status).toBe(400);
    expect(detail(res, 'enabled')).toMatch(/Save a SafeWord/);
    // An invalid phrase in the same request does not help (one word is valid now, so use one over 60 characters)
    expect((await voice(c, { enabled: true, phrase: `${'a'.repeat(30)} ${'b'.repeat(30)}` })).status).toBe(400);
    const s = await prisma.voiceTriggerSettings.findUniqueOrThrow({ where: { userId: c.userId } });
    expect(s.enabled).toBe(false);
    // With a saved phrase it works, and consent is recorded
    await voice(c, { phrase: 'blue umbrella' });
    expect((await voice(c, { enabled: true })).body.data.voice.enabled).toBe(true);
    expect(await prisma.consentRecord.count({ where: { userId: c.userId, type: 'VOICE_ACTIVATION', granted: true } })).toBe(1);
  });

  it('phrase, language and enabled update independently', async () => {
    const c = await newSurvivor();
    await voice(c, { phrase: 'blue umbrella' });
    await voice(c, { enabled: true });
    const lang = await voice(c, { language: 'om-ET' });
    expect(lang.body.data.voice).toMatchObject({ phrase: 'blue umbrella', enabled: true, language: 'om-ET' });
    const off = await voice(c, { enabled: false });
    expect(off.body.data.voice).toMatchObject({ phrase: 'blue umbrella', enabled: false, language: 'om-ET' });
    const changed = await voice(c, { phrase: 'green door' });
    expect(changed.body.data.voice).toMatchObject({ phrase: 'green door', enabled: false, language: 'om-ET' });
    expect((await voice(c, { phrase: 'green door', unknownField: 1 })).status).toBe(400); // strict body
  });

  it('stores the phrase encrypted and returns it only to its owner', async () => {
    const c = await newSurvivor();
    await voice(c, { phrase: 'Purple  Lantern' });
    const row = await prisma.voiceTriggerSettings.findUniqueOrThrow({ where: { userId: c.userId } });
    expect(row.phraseEnc).toBeTruthy();
    expect(row.phraseEnc).not.toMatch(/purple|lantern/i);
    expect(decrypt(row.phraseEnc!)).toBe('purple lantern');
    expect((await c.get('/api/settings')).body.data.voice.phrase).toBe('purple lantern');

    const other = await newSurvivor();
    expect((await other.get('/api/settings')).body.data.voice.phrase).toBeNull();
    for (const role of ['admin', 'org'] as const) {
      const staff = await as(role);
      expect((await staff.get('/api/settings')).status).toBe(403);
      expect((await staff.patch('/api/settings/voice', { phrase: 'take over' })).status).toBe(403);
    }
    const admin = await as('admin');
    const users = await admin.get('/api/admin/users?pageSize=100');
    expect(JSON.stringify(users.body)).not.toMatch(/purple lantern/i);
  });
});
