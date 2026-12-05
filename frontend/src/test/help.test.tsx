import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { I18nProvider } from '../i18n';
import { PreferencesProvider } from '../contexts/PreferencesContext';

// Guest visitor: these pages must work without an account.
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
// System mode (demo vs production) is controllable per test.
const sys = vi.hoisted(() => ({ demo: true }));
vi.mock('../contexts/SystemContext', () => ({ useIsDemo: () => sys.demo, useSystem: () => ({ mode: sys.demo ? 'demo' : 'production' }) }));

import Landing from '../pages/public/Landing';
import { GetHelp, SilentSignals } from '../pages/public/GetHelp';
import Learn from '../pages/public/Learn';
import Kids from '../pages/public/Kids';
import { GAME_IDS, KIDS, rewardsFor, type AgeGroup } from '../content/kids';
import { AWARENESS } from '../content/awareness';

const wrap = (ui: ReactNode, path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <I18nProvider>
        <PreferencesProvider>{ui}</PreferencesProvider>
      </I18nProvider>
    </MemoryRouter>,
  );

let xhrOpen: ReturnType<typeof vi.spyOn>;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  xhrOpen = vi.spyOn(XMLHttpRequest.prototype, 'open');
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const noNetwork = () => {
  expect(xhrOpen).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
};

describe('Simple Help on the landing page', () => {
  it('offers the five one-tap actions, and "I am in danger" does not require an account', () => {
    wrap(<Landing />);
    const section = screen.getByRole('region', { name: 'What do you need right now?' });
    const links = within(section).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/get-help#danger', '/report', '/get-help#unsafe', '/get-help#talk', '/help-nearby']);
    expect(within(section).getByRole('link', { name: /I am in danger/ })).not.toHaveAttribute('href', expect.stringContaining('/dashboard'));
  });
});

describe('Get help now (public)', () => {
  it('shows emergency calls and a user-sent neutral SMS, without any network request', () => {
    wrap(<GetHelp />, '/get-help');
    expect(screen.getByRole('link', { name: /Police.*991/ })).toHaveAttribute('href', 'tel:991');
    expect(screen.getByRole('link', { name: /Ambulance.*907/ })).toHaveAttribute('href', 'tel:907');
    const sms = screen.getByRole('link', { name: /Write the message/ });
    expect(sms.getAttribute('href')).toBe(`sms:?&body=${encodeURIComponent('Please call me as soon as you can.')}`);
    expect(screen.getByText(/cannot confirm it was delivered/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in to use SOS' })).toHaveAttribute('href', '/login');
    noNetwork();
  });

  it('adds location to the message only after the user opts in', () => {
    const getCurrentPosition = vi.fn((ok: PositionCallback) => ok({ coords: { latitude: 9.0301, longitude: 38.7406 } } as GeolocationPosition));
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
    wrap(<GetHelp />, '/get-help');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/Add my current location/));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(decodeURIComponent(screen.getByRole('link', { name: /Write the message/ }).getAttribute('href')!)).toContain('mlat=9.03010&mlon=38.74060');
    noNetwork();
  });

  it('if location cannot be found, says so and the message still works without it', () => {
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: (_ok: PositionCallback, err: PositionErrorCallback) => err({} as GeolocationPositionError) } });
    wrap(<GetHelp />, '/get-help');
    fireEvent.click(screen.getByLabelText(/Add my current location/));
    expect(screen.getByText(/could not be found/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Write the message/ }).getAttribute('href')).not.toContain('openstreetmap');
  });
});

describe('Silent signals', () => {
  it('shows a full-screen message without sending anything, and closes with Escape', () => {
    wrap(<SilentSignals />, '/silent-signals');
    fireEvent.click(screen.getByRole('button', { name: 'I cannot speak.' }));
    expect(screen.getByRole('dialog', { name: 'I cannot speak.' })).toBeInTheDocument();
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    noNetwork();
  });

  it('explains the hand gesture does not alert anyone automatically', () => {
    wrap(<SilentSignals />);
    expect(screen.getByText(/does not alert anyone automatically/)).toBeInTheDocument();
  });

  it('shows the message in the chosen language with an English line for the reader', () => {
    localStorage.setItem('sh_lang', 'am');
    wrap(<SilentSignals />);
    fireEvent.click(screen.getByRole('button', { name: 'እርዳታ እፈልጋለሁ።' }));
    const dlg = screen.getByRole('dialog');
    expect(within(dlg).getByText('I need help.')).toBeInTheDocument();
  });
});

describe('GBV awareness (Learn)', () => {
  it('has every required section and the "never your fault" message', () => {
    wrap(<Learn />);
    for (const name of ['What is GBV?', 'Warning signs', 'How can we prevent GBV?', 'After experiencing GBV', 'Know your rights', 'Test what you know']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    expect(screen.getByText(/It is never your fault/)).toBeInTheDocument();
    noNetwork();
  });

  it('quiz explains each answer and reports the score', () => {
    wrap(<Learn />);
    const quiz = AWARENESS.en!.quiz;
    for (const q of quiz) {
      fireEvent.click(screen.getByRole('button', { name: q.answer ? 'True' : 'False' }));
      expect(screen.getByText(q.explain)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(screen.getByText(`You answered ${quiz.length} of ${quiz.length} correctly.`)).toBeInTheDocument();
  });

  it('says so when a lesson is not yet available in the chosen language', () => {
    localStorage.setItem('sh_lang', 'om');
    wrap(<Learn />);
    expect(screen.getByText(/Afaan Ingiliziin/)).toBeInTheDocument();
  });
});

describe('SafeHer Kids', () => {
  it('lets a child play a game; a wrong answer is explained gently and they can retry', () => {
    wrap(<Kids />);
    fireEvent.click(screen.getByRole('button', { name: '5–8' }));
    fireEvent.click(screen.getByRole('button', { name: /Safe or not safe\?/ }));
    const items = KIDS.en!.safeOrUnsafe.filter((s) => s.ages.includes('young'));
    items.forEach((item, idx) => {
      const wrong = item.answer === 'safe' ? 'Not safe' : 'Safe';
      fireEvent.click(screen.getByRole('button', { name: wrong }));
      expect(screen.queryByRole('button', { name: /^(Next|Finish)$/ })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: item.answer === 'safe' ? 'Safe' : 'Not safe' }));
      fireEvent.click(screen.getByRole('button', { name: idx === items.length - 1 ? 'Finish' : 'Next' }));
    });
    expect(screen.getByText(/You earned a star/)).toBeInTheDocument();
    // Only the age range and finished game ids are kept — no answers, no free text.
    expect(JSON.parse(localStorage.getItem('sh_kids')!)).toEqual({ age: 'young', done: ['safeOrUnsafe'] });
    noNetwork();
  });

  it('never stores what a child types in the safety plan', () => {
    wrap(<Kids />);
    fireEvent.click(screen.getByRole('button', { name: '9–12' }));
    fireEvent.click(screen.getByRole('button', { name: /Build your safety plan/ }));
    fireEvent.change(screen.getByLabelText('Grown-ups I trust'), { target: { value: 'my aunt' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    expect(screen.getByText('my aunt')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    const stored = JSON.stringify({ ...localStorage });
    expect(stored).not.toContain('my aunt');
    noNetwork();
  });

  it('every game has questions for every age group, each with a safe choice', () => {
    const c = KIDS.en!;
    for (const age of ['young', 'middle', 'teen'] as AgeGroup[]) {
      expect(c.safeOrUnsafe.filter((s) => s.ages.includes(age)).length).toBeGreaterThanOrEqual(3);
      for (const g of ['myBody', 'trustedAdult', 'whatWouldYouDo', 'digital'] as const) {
        const qs = c[g].filter((q) => q.ages.includes(age));
        expect(qs.length, `${g}/${age}`).toBeGreaterThanOrEqual(2);
        qs.forEach((q) => expect(q.options.some((o) => o.good)).toBe(true));
      }
    }
  });

  it('rewards are earned by finishing games only', () => {
    expect(rewardsFor([])).toEqual({ star: false, learner: false, kindness: false, champion: false });
    expect(rewardsFor(GAME_IDS)).toEqual({ star: true, learner: true, kindness: true, champion: true });
  });
});

describe('route loading boundary', () => {
  it('a page chunk that fails to load (offline) shows offline-safe links, not a blank page', async () => {
    const { lazy } = await import('react');
    const { RouteBoundary } = await import('../components/RouteBoundary');
    const Broken = lazy(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    wrap(<RouteBoundary><Broken /></RouteBoundary>, '/kids');
    expect(await screen.findByText('This page could not load')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get help now' })).toHaveAttribute('href', '/get-help');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('account-deletion wording (policy Option B)', () => {
  it('every language explains that reports are not deleted, with acknowledgement text, and nothing claims "anonymous statistics only"', async () => {
    const { DICTS } = await import('../i18n');
    for (const lang of ['en', 'am', 'om', 'ti'] as const) {
      const st = DICTS[lang].settings as unknown as Record<string, string>;
      for (const k of ['deleteWarn', 'deleteReports', 'deleteReportsHow', 'deleteAck']) expect(st[k]?.trim().length, `${lang}.${k}`).toBeGreaterThan(10);
      expect(st.deleteReports).toContain('2');
    }
    const en = DICTS.en.settings as unknown as Record<string, string>;
    expect(en.deleteReports).toMatch(/NOT deleted/);
    expect(en.deleteReports).toMatch(/authorised .*administrators/);
    expect(en.deleteWarn + en.deleteReports).not.toMatch(/anonymous statistics/i);
    expect(JSON.stringify(DICTS.en)).not.toMatch(/only (as|for) anonymous statistics/i);
    expect(JSON.stringify(DICTS.en)).not.toMatch(/delete your account and data/i);
  });
});

describe('landing: Learn About GBV card', () => {
  it('links to the existing /learn page without login, in all four languages', async () => {
    const { DICTS } = await import('../i18n');
    const expected = { en: 'Learn About GBV', am: 'ስለ ጾታዊ ጥቃት ይማሩ', om: "Waa'ee GBV Baradhaa", ti: 'ብዛዕባ ጾታዊ ዓመጽ ተማሃሩ' } as const;
    for (const lang of ['en', 'am', 'om', 'ti'] as const) {
      const sh = DICTS[lang].simpleHelp as unknown as Record<string, string>;
      expect(sh.learnTitle).toBe(expected[lang]);
      expect(sh.learnBody.length).toBeGreaterThan(20);
      localStorage.setItem('sh_lang', lang);
      const { unmount } = wrap(<Landing />);
      const link = screen.getByRole('link', { name: new RegExp(expected[lang].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
      expect(link).toHaveAttribute('href', '/learn');
      unmount();
    }
    noNetwork();
  });
});


describe('launch audit: honest emergency and basic-phone information', () => {
  it('landing shows the emergency-number coverage note next to the call buttons', () => {
    wrap(<Landing />);
    const call907 = screen.getByRole('link', { name: '907' });
    expect(call907).toHaveAttribute('href', 'tel:907');
    expect(call907.closest('div')!.parentElement!.textContent).toMatch(/907 \(ambulance\) is confirmed for Addis Ababa only/);
  });

  it('placeholder USSD/SMS codes appear only in demo mode, labelled as a simulator', () => {
    sys.demo = true;
    const demo = wrap(<Landing />);
    expect(screen.getByText('*000#')).toBeInTheDocument();
    expect(screen.getByText(/Demo simulator only — these codes do not work on real phones/)).toBeInTheDocument();
    demo.unmount();
    sys.demo = false;
    wrap(<Landing />);
    expect(screen.queryByText('*000#')).toBeNull();
    expect(screen.getByText(/does not work on real phones yet/)).toBeInTheDocument();
    sys.demo = true;
  });

  it('no interface text claims basic phones already work', async () => {
    const { DICTS } = await import('../i18n');
    const en = JSON.stringify(DICTS.en);
    expect(en).not.toMatch(/SafeHer works by USSD/);
    expect(en).not.toMatch(/Basic phones can use SMS and USSD \(pilot\)/);
  });
});
