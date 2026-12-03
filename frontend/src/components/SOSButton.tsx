import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { cx } from './ui';

export type SosTrigger = 'BUTTON' | 'RAPID_PRESS';

interface Props {
  onActivate: (trigger: SosTrigger) => void;
  holdMs?: number;
  rapidPress?: boolean;
  disabled?: boolean;
  size?: 'md' | 'lg';
}

const TAPS = 3;
const TAP_WINDOW = 2000;

/**
 * Two deliberate activation gestures to avoid accidental alerts:
 *  - press and hold for `holdMs` (progress ring shows how long is left)
 *  - three quick taps within 2 seconds (if enabled)
 * Works with mouse, touch and keyboard (Space/Enter hold or triple-press).
 */
export function SOSButton({ onActivate, holdMs = 2000, rapidPress = true, disabled, size = 'lg' }: Props) {
  const { t } = useI18n();
  const [progress, setProgress] = useState(0);
  const [taps, setTaps] = useState(0);
  const holdStart = useRef<number | null>(null);
  const raf = useRef<number | null>(null);
  const tapTimes = useRef<number[]>([]);
  const fired = useRef(false);
  const tapReset = useRef<number | null>(null);

  const reset = useCallback(() => {
    holdStart.current = null;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setProgress(0);
  }, []);

  const fire = useCallback(
    (trigger: SosTrigger) => {
      if (fired.current) return;
      fired.current = true;
      reset();
      tapTimes.current = [];
      setTaps(0);
      onActivate(trigger);
      setTimeout(() => (fired.current = false), 1500);
    },
    [onActivate, reset],
  );

  // Animation step kept in a ref so the rAF loop never captures a stale or uninitialised callback.
  const tickRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    tickRef.current = () => {
      if (holdStart.current == null) return;
      const p = Math.min(1, (performance.now() - holdStart.current) / holdMs);
      setProgress(p);
      if (p >= 1) fire('BUTTON');
      else raf.current = requestAnimationFrame(() => tickRef.current());
    };
  }, [holdMs, fire]);

  const begin = useCallback(() => {
    if (disabled || holdStart.current != null) return;
    holdStart.current = performance.now();
    raf.current = requestAnimationFrame(() => tickRef.current());
  }, [disabled]);

  const end = useCallback(() => {
    if (holdStart.current == null) return;
    const held = performance.now() - holdStart.current;
    reset();
    if (held < 400 && rapidPress && !disabled) {
      const now = Date.now();
      tapTimes.current = [...tapTimes.current.filter((x) => now - x < TAP_WINDOW), now];
      setTaps(tapTimes.current.length);
      if (tapReset.current) clearTimeout(tapReset.current);
      tapReset.current = window.setTimeout(() => {
        tapTimes.current = [];
        setTaps(0);
      }, TAP_WINDOW);
      if (tapTimes.current.length >= TAPS) fire('RAPID_PRESS');
    }
  }, [reset, rapidPress, disabled, fire]);

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    if (tapReset.current) clearTimeout(tapReset.current);
  }, []);

  const dim = size === 'lg' ? 'size-44 sm:size-52' : 'size-32';
  const R = 47;
  const C = 2 * Math.PI * R;
  const remaining = TAPS - taps;
  const status = progress > 0 ? t('sos.holding') : taps > 0 && remaining > 0 ? t('sos.tapsRemaining', { count: remaining }) : t('dashboard.sosHint');

  return (
    <div className="flex flex-col items-center gap-4">
      <div className={cx('relative grid place-items-center', dim)}>
        {!disabled && <span className="sos-ring absolute inset-0 rounded-full bg-ember-500/25" aria-hidden />}
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-ember-100)" strokeWidth="4" />
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-ember-700)" strokeWidth="4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
        </svg>
        <button
          type="button"
          disabled={disabled}
          aria-label={`${t('sos.button')} — ${t('sos.holdLabel')}. ${t('dashboard.sosHint')}`}
          aria-describedby="sos-status"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId); // absent on some older browsers
            begin();
          }}
          onPointerUp={end}
          onPointerCancel={reset}
          onPointerLeave={() => holdStart.current != null && reset()}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              begin();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              end();
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
          className={cx(
            'relative grid touch-none select-none place-items-center rounded-full font-sans text-white transition-transform',
            'bg-[radial-gradient(circle_at_35%_30%,var(--color-ember-500),var(--color-ember-700))] shadow-[0_12px_30px_-8px_rgb(143_42_28/0.6)]',
            'active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60',
            size === 'lg' ? 'size-[8.5rem] sm:size-40' : 'size-24',
          )}
        >
          <span className={cx('font-extrabold tracking-wider', size === 'lg' ? 'text-4xl sm:text-5xl' : 'text-2xl')}>{t('sos.button')}</span>
        </button>
      </div>
      <p id="sos-status" aria-live="polite" className="min-h-6 text-center text-sm font-medium text-ink-soft">
        {status}
      </p>
    </div>
  );
}
