/** SafeWord rules — must stay identical to backend/src/validators/schemas.ts (voiceSettingsSchema). */
export const SAFEWORD_MAX_LENGTH = 60;
export const SAFEWORD_MIN_WORDS = 1;
export const SAFEWORD_LANGUAGES = ['en-US', 'am-ET', 'om-ET', 'ti-ET'] as const;

/** Voice recognition can mishear, so a voice-triggered alert ALWAYS gets at least this long to be cancelled. */
export const VOICE_MIN_CANCEL_SECONDS = 5;

/**
 * Seconds of "Don't send" countdown before an alert goes out. The user's setting applies (0 is allowed for a
 * deliberate button press), but never less than VOICE_MIN_CANCEL_SECONDS for the SafeWord voice trigger.
 */
export function cancelWindowFor(trigger: string, settingSeconds: number | undefined): number {
  const s = settingSeconds ?? 5;
  return trigger === 'VOICE' ? Math.max(VOICE_MIN_CANCEL_SECONDS, s) : s;
}

/** Leading/trailing spaces removed and any run of whitespace collapsed to one space. */
export const normalizeSafeWord = (raw: string) => raw.trim().replace(/\s+/g, ' ');

export type SafeWordError = 'empty' | 'oneWord' | 'tooLong';

export function validateSafeWord(raw: string): { value: string; error: SafeWordError | null } {
  const value = normalizeSafeWord(raw);
  if (!value) return { value, error: 'empty' };
  if (value.length > SAFEWORD_MAX_LENGTH) return { value, error: 'tooLong' };
  if (value.split(' ').length < SAFEWORD_MIN_WORDS) return { value, error: 'oneWord' };
  return { value, error: null };
}
