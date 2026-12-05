import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { DICTS, I18nProvider, translate } from '../i18n';
const en = DICTS.en;
import { SOSButton } from '../components/SOSButton';
import { VerificationBadge } from '../components/status';
import { matchesPhrase } from '../hooks/useVoiceTrigger';
import { quickExit } from '../hooks/misc';

function leaves(o: unknown, prefix = ''): string[] {
  if (typeof o === 'string') return [prefix];
  if (Array.isArray(o)) return o.flatMap((v, i) => leaves(v, `${prefix}.${i}`));
  return Object.entries(o as object).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}
const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown>)?.[k], o);

describe('i18n', () => {
  const keys = leaves(en);

  it.each(['am', 'om', 'ti'] as const)('%s has every English key with non-empty text', (lang) => {
    const missing = keys.filter((k) => typeof get(DICTS[lang], k) !== 'string' || !(get(DICTS[lang], k) as string).trim());
    expect(missing).toEqual([]);
  });

  it.each(['am', 'om', 'ti'] as const)('%s keeps the same {{placeholders}} as English', (lang) => {
    const bad = keys.filter((k) => {
      const ph = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join();
      return ph(get(en, k) as string) !== ph(get(DICTS[lang], k) as string);
    });
    expect(bad).toEqual([]);
  });

  it('interpolates variables and falls back to the key for unknown paths', () => {
    expect(translate('en', 'dashboard.greeting', { name: 'Liya' })).toBe('Hello, Liya');
    expect(translate('am', 'dashboard.greeting', { name: 'Liya' })).toBe('ሰላም፣ Liya');
    expect(translate('en', 'does.not.exist')).toBe('does.not.exist');
  });

  it('emergency instructions mention the emergency numbers in every language', () => {
    for (const lang of ['en', 'am', 'om', 'ti'] as const) {
      expect(translate(lang, 'sos.failedHelp')).toContain('991');
      expect(translate(lang, 'quickExit.note').length).toBeGreaterThan(20);
    }
  });
});

describe('SOS button', () => {
  const setup = (onActivate = vi.fn(), rapidPress = true) => {
    render(
      <I18nProvider>
        <SOSButton onActivate={onActivate} rapidPress={rapidPress} holdMs={2000} />
      </I18nProvider>,
    );
    return { onActivate, btn: screen.getByRole('button', { name: /SOS/ }) };
  };
  const tap = (btn: HTMLElement) => {
    fireEvent.pointerDown(btn, { pointerId: 1 });
    fireEvent.pointerUp(btn, { pointerId: 1 });
  };

  it('does not activate on a single tap', () => {
    const { onActivate, btn } = setup();
    tap(btn);
    expect(onActivate).not.toHaveBeenCalled();
    expect(screen.getByText(/Tap 2 more/)).toBeInTheDocument();
  });

  it('activates with three quick taps', () => {
    const { onActivate, btn } = setup();
    tap(btn);
    tap(btn);
    tap(btn);
    expect(onActivate).toHaveBeenCalledWith('RAPID_PRESS');
  });

  it('ignores rapid taps when the user disabled them', () => {
    const { onActivate, btn } = setup(vi.fn(), false);
    tap(btn);
    tap(btn);
    tap(btn);
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('activates after holding for the configured duration', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance', 'setTimeout'] });
    const { onActivate, btn } = setup();
    fireEvent.pointerDown(btn, { pointerId: 1 });
    await act(async () => {
      vi.advanceTimersByTime(2200);
    });
    expect(onActivate).toHaveBeenCalledWith('BUTTON');
    vi.useRealTimers();
  });
});

describe('voice phrase matching', () => {
  it('matches the phrase inside a longer transcript, ignoring case and punctuation', () => {
    expect(matchesPhrase('Okay, Blue Umbrella now!', 'blue umbrella')).toBe(true);
    expect(matchesPhrase('ሰማያዊ ጃንጥላ።', 'ሰማያዊ ጃንጥላ')).toBe(true);
  });
  it('does not match partial or unrelated speech', () => {
    expect(matchesPhrase('the umbrella is blue', 'blue umbrella')).toBe(false);
    expect(matchesPhrase('blue', 'blue umbrella')).toBe(false);
  });
  it('one-word SafeWord: matches only the whole word, never part of another word', () => {
    expect(matchesPhrase('Please, Umbrella!', 'umbrella')).toBe(true);
    expect(matchesPhrase('i need help now', 'help')).toBe(true);
    expect(matchesPhrase('that was helpful', 'help')).toBe(false);
    expect(matchesPhrase('i listen often', 'ten')).toBe(false);
    expect(matchesPhrase('ጃንጥላ።', 'ጃንጥላ')).toBe(true);
    expect(matchesPhrase('', 'umbrella')).toBe(false);
    expect(matchesPhrase('anything', '')).toBe(false);
  });
});

describe('organisation labels', () => {
  it('a demo organisation is never shown as verified', () => {
    render(
      <I18nProvider>
        <VerificationBadge org={{ isDemo: true, verificationStatus: 'VERIFIED' }} />
      </I18nProvider>,
    );
    expect(screen.getByText(/Demo — not a real organisation/)).toBeInTheDocument();
    expect(screen.queryByText(/Verified by SafeHer/)).toBeNull();
  });
});

describe('quick exit', () => {
  it('clears session storage and replaces the current history entry', () => {
    sessionStorage.setItem('x', '1');
    const replace = vi.fn();
    const orig = window.location;
    Object.defineProperty(window, 'location', { value: { ...orig, replace }, configurable: true });
    quickExit();
    expect(sessionStorage.getItem('x')).toBeNull();
    expect(replace).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\//));
    Object.defineProperty(window, 'location', { value: orig, configurable: true });
  });
});
