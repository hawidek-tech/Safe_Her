/** SafeWord rules — must stay identical to backend/src/validators/schemas.ts (voiceSettingsSchema). */
export const SAFEWORD_MAX_LENGTH = 60;
export const SAFEWORD_MIN_WORDS = 2;
export const SAFEWORD_LANGUAGES = ['en-US', 'am-ET', 'om-ET', 'ti-ET'] as const;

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
