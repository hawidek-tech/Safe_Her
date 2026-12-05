import { Link } from 'react-router-dom';
import { Globe, LogOut, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { LANGUAGES, useI18n, type Lang } from '../i18n';
import { useOnline, quickExit } from '../hooks/misc';
import { useTTS } from '../hooks/useSpeech';
import { usePrefs } from '../contexts/PreferencesContext';
import { cx } from './ui';

/** Mark: an open doorway (sanctuary) with a rising sun — shelter and hope. */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect width="40" height="40" rx="12" fill="var(--color-plum-700)" />
      <path d="M11 31V19.5C11 14.25 15.03 10 20 10s9 4.25 9 9.5V31" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="20" cy="22.5" r="4" fill="var(--color-rose-400)" />
      <path d="M14.5 31h11" stroke="var(--color-rose-400)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = '/', compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-lg" aria-label="SafeHer home">
      <LogoMark />
      {/* Wordmark hidden on very narrow phones so Quick exit always fits (launch audit L1). */}
      {!compact && <span className="hidden font-display text-[1.4rem] font-semibold tracking-tight text-ink min-[360px]:inline">SafeHer</span>}
    </Link>
  );
}

export function QuickExitButton({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={quickExit}
      title={t('quickExit.hint')}
      className={cx(
        'inline-flex min-h-10 max-w-[10rem] shrink-0 items-center gap-2 rounded-xl bg-ink px-3 py-1 text-left text-sm font-semibold leading-tight text-white shadow-sm transition-colors hover:bg-black sm:max-w-none sm:whitespace-nowrap sm:px-3.5',
        className,
      )}
    >
      <LogOut className="size-4" aria-hidden />
      {t('quickExit.label')}
      <span className="sr-only">. {t('quickExit.note')}</span>
    </button>
  );
}

export function LanguageSwitcher({ onChange, className }: { onChange?: (l: Lang) => void; className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={className}>
    <label className="relative inline-flex h-10 items-center rounded-xl border border-line bg-white pl-3 pr-2 text-sm">
      <Globe className="size-4 text-ink-faint" aria-hidden />
      <span className="sr-only">{t('auth.language')}</span>
      <select
        value={lang}
        onChange={(e) => {
          const l = e.target.value as Lang;
          setLang(l);
          onChange?.(l);
        }}
        className="h-full cursor-pointer appearance-none bg-transparent pl-2 pr-1 font-medium text-ink focus:outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.native}
          </option>
        ))}
      </select>
    </label>
    </div>
  );
}

export function ReadAloud({ text, className }: { text: string; className?: string }) {
  const { t, speechLang } = useI18n();
  const { prefs } = usePrefs();
  const { speak, stop, speaking, supported } = useTTS(speechLang);
  if (!supported || !prefs.readAloud) return null;
  return (
    <button
      type="button"
      onClick={() => (speaking ? stop() : speak(text))}
      className={cx('inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-plum-700 hover:bg-plum-50', className)}
      aria-pressed={speaking}
    >
      {speaking ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
      {speaking ? t('common.stopReading') : t('common.readAloud')}
    </button>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  const { t } = useI18n();
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-warn-bg px-4 py-2 text-center text-sm font-medium text-warn">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      {t('offlineBanner')}
    </div>
  );
}

export function TranslationNote() {
  const { lang, t } = useI18n();
  if (lang === 'en') return null;
  return <p className="text-xs text-ink-faint">{t('translationNote')}</p>;
}

export function Tibeb({ className }: { className?: string }) {
  return <div className={cx('tibeb', className)} aria-hidden />;
}
