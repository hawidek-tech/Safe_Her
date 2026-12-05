import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookHeart, HandHeart, HeartHandshake, Lock, MapPin, MessageSquare, Phone, ShieldAlert, Siren, Smartphone, WifiOff, X } from 'lucide-react';
import { translate, useI18n } from '../../i18n';
import { useAuth } from '../../contexts/AuthContext';
import { Alert, Button, Checkbox, PageHeader } from '../../components/ui';
import { ReadAloud } from '../../components/brand';

/** Emergency numbers already used across SafeHer (landing, safety info). Confirm locally. */
const NUMBERS = [
  { n: '991', key: 'getHelp.callPolice' },
  { n: '907', key: 'getHelp.callAmbulance' },
] as const;

function Section({ id, icon, title, tone, children }: { id: string; icon: React.ReactNode; title: string; tone?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={`card scroll-mt-24 p-6 sm:p-7 ${tone ?? ''}`}>
      <h2 id={`${id}-h`} className="flex items-center gap-3 text-2xl font-semibold [&_svg]:size-6">{icon}{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/**
 * Message a trusted person through the phone's own SMS app. SafeHer sends nothing and stores nothing;
 * location is added to the message text only if the user ticks the box.
 */
function TrustedMessage() {
  const { t } = useI18n();
  const [withLocation, setWithLocation] = useState(false);
  const [loc, setLoc] = useState<{ state: 'idle' | 'locating' | 'ok' | 'failed'; link?: string }>({ state: 'idle' });

  const toggleLocation = (on: boolean) => {
    setWithLocation(on);
    if (!on) return setLoc({ state: 'idle' });
    if (!navigator.geolocation) return setLoc({ state: 'failed' });
    setLoc({ state: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const lat = p.coords.latitude.toFixed(5);
        const lon = p.coords.longitude.toFixed(5);
        setLoc({ state: 'ok', link: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}` });
      },
      () => setLoc({ state: 'failed' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const body = [t('getHelp.messageText'), withLocation && loc.link ? loc.link : ''].filter(Boolean).join(' ');
  // `sms:?&body=` is understood by both Android and iOS messaging apps.
  const href = `sms:?&body=${encodeURIComponent(body)}`;

  return (
    <div className="rounded-2xl border border-line bg-linen p-5">
      <h3 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal"><MessageSquare className="size-5 text-plum-600" aria-hidden />{t('getHelp.messageTitle')}</h3>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">{t('getHelp.messageBody')}</p>
      <p className="mt-3 rounded-xl bg-white px-4 py-3 font-medium">“{t('getHelp.messageText')}”</p>
      <div className="mt-3">
        <Checkbox label={t('getHelp.addLocation')} hint={t('getHelp.locationHint')} checked={withLocation} onChange={(e) => toggleLocation(e.target.checked)} />
      </div>
      <div role="status" aria-live="polite" className="mt-2 text-sm">
        {withLocation && loc.state === 'locating' && <span className="text-ink-faint">{t('getHelp.locating')}</span>}
        {withLocation && loc.state === 'failed' && <span className="text-warn">{t('getHelp.locationFailed')}</span>}
      </div>
      <a
        href={href}
        aria-disabled={withLocation && loc.state === 'locating'}
        className="mt-3 inline-flex h-12 items-center gap-2 rounded-xl bg-plum-700 px-5 font-semibold text-white hover:bg-plum-800 aria-disabled:pointer-events-none aria-disabled:opacity-60"
      >
        <Smartphone className="size-4" aria-hidden /> {t('getHelp.writeMessage')}
      </a>
    </div>
  );
}

/** Public "help right now" page: no account, no network calls, nothing sent without the user's action. */
export function GetHelp() {
  const { t, raw } = useI18n();
  const { user } = useAuth();
  const dangerSteps = raw<string[]>('getHelp.dangerSteps');
  const unsafeSteps = raw<string[]>('getHelp.unsafeSteps');
  const isSurvivor = user?.role === 'SURVIVOR';
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' });
  }, [hash]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader title={t('getHelp.title')} intro={t('getHelp.intro')} />

      <Section id="danger" icon={<Siren className="text-ember-600" />} title={t('getHelp.dangerTitle')} tone="border-ember-100">
        <div className="grid gap-3 sm:grid-cols-2">
          {NUMBERS.map(({ n, key }) => (
            <a key={n} href={`tel:${n}`} className="flex h-16 items-center justify-between rounded-2xl bg-ember-600 px-5 text-white hover:bg-ember-700">
              <span className="flex items-center gap-2 text-lg font-semibold"><Phone className="size-5" aria-hidden />{t(key)}</span>
              <span className="font-display text-3xl font-semibold">{n}</span>
            </a>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-faint">{t('safety.numbersNote')}</p>
        <ol className="mt-5 space-y-3">
          {dangerSteps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ember-50 font-semibold text-ember-700">{i + 1}</span>
              <span className="pt-0.5 leading-relaxed">{s}</span>
            </li>
          ))}
        </ol>
        <ReadAloud className="-ml-2 mt-3" text={`${t('getHelp.dangerTitle')}. ${dangerSteps.join(' ')}`} />
        <div className="mt-5 space-y-4">
          <TrustedMessage />
          <div className="rounded-2xl border border-line p-5">
            <h3 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal"><ShieldAlert className="size-5 text-ember-600" aria-hidden />{t('getHelp.sosTitle')}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{t('getHelp.sosBody')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {isSurvivor ? (
                <Link to="/dashboard/emergency" className="inline-flex h-11 items-center gap-2 rounded-xl bg-ember-600 px-5 font-semibold text-white hover:bg-ember-700">{t('getHelp.sosOpen')}</Link>
              ) : (
                <>
                  <Link to="/login" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-5 font-semibold hover:border-plum-300">{t('getHelp.sosSignIn')}</Link>
                  <Link to="/register" className="inline-flex h-11 items-center rounded-xl px-4 font-semibold text-plum-700 hover:bg-plum-50">{t('getHelp.sosRegister')}</Link>
                </>
              )}
              <Link to="/silent-signals" className="inline-flex h-11 items-center rounded-xl px-4 font-semibold text-plum-700 hover:bg-plum-50">{t('getHelp.silentLink')}</Link>
            </div>
          </div>
          <Alert tone="warning" title={t('getHelp.offlineTitle')}>
            <span className="flex gap-2"><WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />{t('getHelp.offlineBody')}</span>
          </Alert>
        </div>
      </Section>

      <Section id="unsafe" icon={<Lock className="text-plum-600" />} title={t('getHelp.unsafeTitle')}>
        <ul className="space-y-3">
          {unsafeSteps.map((s) => (
            <li key={s} className="flex gap-3 leading-relaxed"><MapPin className="mt-1 size-4 shrink-0 text-plum-600" aria-hidden />{s}</li>
          ))}
        </ul>
        <ReadAloud className="-ml-2 mt-3" text={`${t('getHelp.unsafeTitle')}. ${unsafeSteps.join(' ')}`} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to={isSurvivor ? '/dashboard/safety-plan' : '/login'} className="inline-flex h-11 items-center rounded-xl bg-plum-700 px-5 font-semibold text-white hover:bg-plum-800">{t('getHelp.safetyPlan')}</Link>
          <Link to="/safety" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 font-semibold hover:border-plum-300">{t('getHelp.safetyInfo')}</Link>
          <Link to="/digital-safety" className="inline-flex h-11 items-center rounded-xl px-4 font-semibold text-plum-700 hover:bg-plum-50">{t('getHelp.digitalSafety')}</Link>
        </div>
      </Section>

      <Section id="talk" icon={<HeartHandshake className="text-rose-700" />} title={t('getHelp.talkTitle')}>
        <p className="leading-relaxed text-ink-soft">{t('getHelp.talkBody')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/services?category=COUNSELLING" className="inline-flex h-11 items-center gap-2 rounded-xl bg-plum-700 px-5 font-semibold text-white hover:bg-plum-800"><HandHeart className="size-4" aria-hidden />{t('getHelp.findCounselling')}</Link>
          <Link to="/services?category=SOCIAL_SUPPORT" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 font-semibold hover:border-plum-300">{t('getHelp.findSocial')}</Link>
          <Link to="/services?category=GBV_ORGANIZATION" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 font-semibold hover:border-plum-300">{t('getHelp.findGbv')}</Link>
        </div>
      </Section>

      <p className="flex items-center justify-center gap-2 rounded-2xl bg-rose-50 px-5 py-4 text-center font-semibold text-rose-700">
        <BookHeart className="size-5 shrink-0" aria-hidden /> {t('getHelp.notYourFault')}
      </p>
    </div>
  );
}

const SIGNAL_KEYS = ['needHelp', 'cannotSpeak', 'medical', 'legal', 'safePlace', 'contactMe'] as const;

/** Three-step Signal for Help illustration (simple line drawings, no people depicted). */
function HandStep({ step }: { step: 0 | 1 | 2 }) {
  const stroke = 'var(--color-plum-700)';
  return (
    <svg viewBox="0 0 80 90" className="h-24 w-auto" aria-hidden>
      <rect x="20" y="40" width="40" height="40" rx="12" fill="var(--color-rose-100)" stroke={stroke} strokeWidth="3" />
      {step < 2 ? (
        [24, 34, 44, 54].map((x) => <rect key={x} x={x - 4} y="10" width="9" height="34" rx="4.5" fill="var(--color-rose-100)" stroke={stroke} strokeWidth="3" />)
      ) : (
        <path d="M20 46 q20 -14 40 0" fill="var(--color-rose-100)" stroke={stroke} strokeWidth="3" />
      )}
      {step === 0 && <rect x="2" y="44" width="24" height="9" rx="4.5" transform="rotate(-35 14 48)" fill="var(--color-rose-100)" stroke={stroke} strokeWidth="3" />}
      {step === 1 && <rect x="22" y="52" width="26" height="9" rx="4.5" fill="var(--color-rose-400)" stroke={stroke} strokeWidth="3" />}
      {step === 2 && [26, 36, 46].map((x) => <line key={x} x1={x + 4} y1="48" x2={x + 4} y2="62" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />)}
    </svg>
  );
}

/** Silent messages shown full screen on the user's own device. Never sends anything, never starts SOS. */
export function SilentSignals() {
  const { t, lang, raw } = useI18n();
  const [shown, setShown] = useState<(typeof SIGNAL_KEYS)[number] | null>(null);
  const steps = raw<string[]>('signals.gestureSteps');

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setShown(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <PageHeader title={t('signals.title')} intro={t('signals.intro')} />
      <section aria-labelledby="pick" className="card p-6">
        <h2 id="pick" className="text-xl font-semibold">{t('signals.pick')}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {SIGNAL_KEYS.map((k) => (
            <button key={k} type="button" onClick={() => setShown(k)} className="min-h-16 rounded-2xl border border-line bg-linen px-5 py-4 text-left text-lg font-semibold hover:border-plum-300 hover:bg-plum-50">
              {t(`signals.messages.${k}`)}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-ink-faint">{t('signals.noAutoSos')}</p>
      </section>

      <section aria-labelledby="gesture" className="card p-6">
        <h2 id="gesture" className="text-xl font-semibold">{t('signals.gestureTitle')}</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s} className="flex flex-col items-center rounded-2xl bg-linen p-4 text-center">
              <HandStep step={i as 0 | 1 | 2} />
              <span className="mt-2 font-semibold">{i + 1}. {s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 leading-relaxed text-ink-soft">{t('signals.gestureNote')}</p>
        <ReadAloud className="-ml-2 mt-2" text={`${t('signals.gestureTitle')}. ${steps.join(' ')} ${t('signals.gestureNote')}`} />
      </section>

      <section aria-labelledby="phrase" className="card p-6">
        <h2 id="phrase" className="text-xl font-semibold">{t('signals.phraseTitle')}</h2>
        <p className="mt-2 leading-relaxed text-ink-soft">{t('signals.phraseBody')}</p>
        <p className="mt-2 text-sm text-ink-faint">{t('signals.safeWordLink')}</p>
      </section>

      {shown && (
        <div role="dialog" aria-modal="true" aria-label={t(`signals.messages.${shown}`)} className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-white p-6 text-center">
          <p className="text-5xl font-bold leading-tight text-ink sm:text-7xl">{t(`signals.messages.${shown}`)}</p>
          {lang !== 'en' && <p className="mt-6 text-2xl font-semibold text-ink-soft sm:text-3xl">{translate('en', `signals.messages.${shown}`)}</p>}
          <Button autoFocus variant="outline" size="lg" className="mt-12" icon={<X className="size-5" />} onClick={() => setShown(null)}>
            {t('signals.close')}
          </Button>
        </div>
      )}
    </div>
  );
}
