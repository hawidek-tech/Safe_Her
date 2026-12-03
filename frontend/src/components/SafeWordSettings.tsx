import { useEffect, useState, type ReactNode } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { LANGUAGES, useI18n } from '../i18n';
import { apiErrorMessage, fieldError } from '../services/api';
import { normalizeSafeWord, SAFEWORD_MAX_LENGTH, validateSafeWord, type SafeWordError } from '../utils/safeword';
import { Alert, Button, Input, Select, Toggle } from './ui';

export interface VoiceState {
  enabled: boolean;
  phrase: string | null;
  language: string;
}
export type VoicePatch = Partial<{ enabled: boolean; phrase: string; language: string }>;

const ERROR_KEY: Record<SafeWordError, string> = { empty: 'safeword.errEmpty', oneWord: 'safeword.errOneWord', tooLong: 'safeword.errTooLong' };

/**
 * SafeWord controls. The phrase, the recognition language and the on/off switch each save ONLY
 * their own field. The phrase is validated with the same rules as the server before it is sent;
 * server validation messages are shown as returned; typed input is never cleared on failure.
 */
export function SafeWordSettings({ voice, onUpdate, children }: { voice: VoiceState; onUpdate: (patch: VoicePatch) => Promise<void>; children?: ReactNode }) {
  const { t } = useI18n();
  const saved = voice.phrase ?? '';
  const [draft, setDraft] = useState(saved);
  const [showErrors, setShowErrors] = useState(false);
  const [phraseServerError, setPhraseServerError] = useState<string | null>(null);
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'phrase' | 'remove' | 'language' | 'enabled' | null>(null);

  // Only a change of the SAVED phrase replaces the input (e.g. after a successful save elsewhere).
  useEffect(() => {
    setDraft(saved);
  }, [saved]);

  const { value, error } = validateSafeWord(draft);
  const dirty = value !== saved;
  const localError = error ? t(ERROR_KEY[error], { n: value.length }) : null;
  const phraseError = phraseServerError ?? (showErrors || (dirty && draft.length > 0) ? localError : null);

  const savePhrase = async () => {
    setNotice(null);
    setPhraseServerError(null);
    setShowErrors(true);
    if (error) return; // client-side rules match the server; nothing is sent
    setBusy('phrase');
    try {
      await onUpdate({ phrase: value });
      setShowErrors(false);
      setNotice(t('safeword.phraseSaved'));
    } catch (e) {
      setPhraseServerError(fieldError(e, 'phrase') ?? apiErrorMessage(e, t('common.error'))); // draft is kept
    } finally {
      setBusy(null);
    }
  };

  const removePhrase = async () => {
    setNotice(null);
    setPhraseServerError(null);
    setBusy('remove');
    try {
      await onUpdate({ phrase: '' });
      setShowErrors(false);
      setNotice(t('safeword.phraseRemoved'));
    } catch (e) {
      setPhraseServerError(apiErrorMessage(e, t('common.error')));
    } finally {
      setBusy(null);
    }
  };

  const changeLanguage = async (language: string) => {
    setNotice(null);
    setLanguageError(null);
    setBusy('language');
    try {
      await onUpdate({ language });
    } catch (e) {
      setLanguageError(fieldError(e, 'language') ?? apiErrorMessage(e, t('common.error')));
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (enabled: boolean) => {
    setNotice(null);
    setToggleError(null);
    setBusy('enabled');
    try {
      await onUpdate({ enabled });
    } catch (e) {
      setToggleError(fieldError(e, 'enabled') ?? apiErrorMessage(e, t('common.error')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {notice && <Alert tone="success" title={notice} />}
      <div>
        <Input
          label={t('voice.phrase')}
          hint={`${t('voice.phraseHint')} ${t('safeword.counter', { n: normalizeSafeWord(draft).length })}`}
          value={draft}
          maxLength={SAFEWORD_MAX_LENGTH * 2}
          error={phraseError ?? undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setPhraseServerError(null);
            setNotice(null);
          }}
          onBlur={() => draft.length > 0 && setShowErrors(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              savePhrase();
            }
          }}
          autoComplete="off"
          spellCheck={false}
        />
        {dirty && !phraseError && saved && <p className="mt-1 text-xs text-warn">{t('safeword.unsaved')}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" icon={<Save className="size-4" />} loading={busy === 'phrase'} disabled={!!busy || (!dirty && !!saved)} onClick={savePhrase}>
          {t('safeword.savePhrase')}
        </Button>
        {saved && (
          <Button variant="ghost" className="text-ember-600" icon={<Trash2 className="size-4" />} loading={busy === 'remove'} disabled={!!busy} onClick={removePhrase}>
            {t('safeword.removePhrase')}
          </Button>
        )}
      </div>
      <Select label={t('voice.language')} value={voice.language} disabled={busy === 'language'} error={languageError ?? undefined} onChange={(e) => changeLanguage(e.target.value)}>
        {LANGUAGES.map((l) => (
          <option key={l.speech} value={l.speech}>
            {l.native}
          </option>
        ))}
      </Select>
      <p className="text-xs text-ink-faint">{t('voice.amharicNote')}</p>
      <div>
        <Toggle
          label={t('voice.enable')}
          hint={!saved ? t('safeword.needPhrase') : undefined}
          checked={voice.enabled}
          disabled={!saved || busy === 'enabled'}
          onChange={toggle}
        />
        {toggleError && (
          <p role="alert" className="text-sm font-medium text-ember-600">
            {toggleError}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
