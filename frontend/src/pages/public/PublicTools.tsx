import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookHeart, CheckCircle2, Clock, FlaskConical, HeartPulse, MapPin, MessageSquare, Phone, Scale, ShieldAlert, Smartphone, Users, WifiOff } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useAuth } from '../../contexts/AuthContext';
import { emergencyService, orgService, simulatorService } from '../../services';
import { toApiError } from '../../services/api';
import { useOnline } from '../../hooks/misc';
import { Alert, Badge, Button, PageHeader, Spinner, cx } from '../../components/ui';
import { ReadAloud } from '../../components/brand';
import { ServiceDirectory } from '../../components/ServiceDirectory';
import { VerificationBadge } from '../../components/status';

export function PublicServices() {
  const { t } = useI18n();
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <PageHeader title={t('services.title')} intro={t('services.intro')} />
      {!user && (
        <Alert tone="info" className="mb-5" title={t('services.requestReferral')}>
          <Link to="/login" className="font-semibold underline">{t('nav.login')}</Link>
        </Alert>
      )}
      <ServiceDirectory canRefer={user?.role === 'SURVIVOR'} />
    </div>
  );
}

/**
 * Offline-capable safety information. All text is bundled with the app (no network needed);
 * the service worker caches the app shell. Saved services come from the last online directory load.
 */
export function SafetyInfo() {
  const { t, formatDate, lang } = useI18n();
  const online = useOnline();
  const cache = orgService.cached();
  const [swReady, setSwReady] = useState(false);
  useEffect(() => {
    navigator.serviceWorker?.getRegistration().then((r) => setSwReady(!!r?.active));
  }, []);
  const sections = [
    { icon: <ShieldAlert />, title: t('safety.dangerTitle'), body: t('landing.dangerBody'), tone: 'border-ember-100 bg-ember-50/60' },
    { icon: <BookHeart />, title: t('safety.planTitle'), body: PLAN[lang] },
    { icon: <Scale />, title: t('safety.rightsTitle'), body: RIGHTS[lang] },
    { icon: <HeartPulse />, title: t('safety.healthTitle'), body: HEALTH[lang] },
    { icon: <MessageSquare />, title: t('safety.reportTitle'), body: t('safety.report') },
    { icon: <Users />, title: t('safety.contactsTitle'), body: t('safety.contacts') },
  ];
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <PageHeader
        title={t('safety.title')}
        intro={t('safety.intro')}
        actions={swReady ? <Badge tone="ok" icon={<CheckCircle2 className="size-3.5" />}>{t('safety.offlineReady')}</Badge> : <Badge tone="neutral">{t('safety.notCached')}</Badge>}
      />
      <ReadAloud className="-ml-2 mb-5" text={sections.map((s) => `${s.title}. ${s.body}`).join(' ')} />
      {!online && <Alert tone="warning" className="mb-5" title={t('safety.onlineOnly')} />}

      <section className="card mb-5 p-6">
        <h2 className="text-xl font-semibold">{t('safety.numbersTitle')}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['991', t('safety.police')],
            ['907', t('safety.ambulance')],
            ['939', t('safety.fire')],
          ].map(([n, l]) => (
            <a key={n} href={`tel:${n}`} className="flex items-center justify-between rounded-2xl border border-line bg-linen px-4 py-3 hover:border-plum-300">
              <span className="font-medium">{l}</span>
              <span className="flex items-center gap-1.5 font-display text-2xl font-semibold text-plum-700">
                <Phone className="size-4" /> {n}
              </span>
            </a>
          ))}
        </div>
        <p className="mt-3 text-sm text-ink-faint">{t('safety.numbersNote')}</p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((s) => (
          <section key={s.title} className={cx('card p-6', s.tone)}>
            <h2 className="flex items-center gap-2.5 font-sans text-lg font-semibold tracking-normal [&_svg]:size-5 [&_svg]:text-plum-600">
              {s.icon} {s.title}
            </h2>
            <p className="mt-2 leading-relaxed text-ink-soft">{s.body}</p>
          </section>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-semibold">{t('safety.savedServices')}</h2>
        {cache ? (
          <>
            <p className="mb-3 flex items-center gap-1.5 text-sm text-ink-faint">
              <Clock className="size-4" /> {t('services.cachedNote', { time: formatDate(cache.savedAt) })}
            </p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {cache.data.map((o) => (
                <li key={o.id} className="card p-4">
                  <p className="font-semibold">{o.name}</p>
                  <p className="text-sm text-ink-faint">
                    {t(`services.category.${o.category}`)} · {o.city}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <VerificationBadge org={o} />
                    {o.phone && <span className="text-sm font-medium">{o.phone}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Alert tone="neutral" title={t('safety.noSavedServices')} />
        )}
      </section>
    </div>
  );
}

// Reviewed curated texts mirrored from the backend safety content (bundled for offline use).
const PLAN: Record<string, string> = {
  en: 'Keep important documents, some money and a charged phone ready. Agree a code word with someone you trust. Know the nearest safe place you can go.',
  am: 'አስፈላጊ ሰነዶችን፣ ትንሽ ገንዘብና የተሞላ ስልክ ያዘጋጁ። ከሚያምኑት ሰው ጋር ሚስጥራዊ ቃል ይስማሙ። በአቅራቢያ ያለ ደህና ቦታ ይወቁ።',
  om: "Galmeewwan barbaachisoo, maallaqa xiqqaa fi bilbila chaarjii qabu qopheessaa. Nama amantan waliin jecha iccitii walii galaa. Bakka nagaa dhihoo jiru beekaa.",
  ti: 'ኣገደስቲ ሰነዳት፣ ቁሩብ ገንዘብን ዝተመልአ ስልክን ኣዳልዉ። ምስ እትኣምንዎ ሰብ ምስጢራዊ ቃል ተሰማምዑ። ኣብ ቀረባ ዘሎ ውሑስ ቦታ ፍለጡ።',
};
const RIGHTS: Record<string, string> = {
  en: 'Violence is never your fault. You have the right to health care, legal help and to be treated with respect. You decide whether and when to report.',
  am: 'ጥቃት በፍጹም የእርስዎ ጥፋት አይደለም። የጤና አገልግሎት፣ የሕግ ድጋፍ የማግኘትና በክብር የመስተናገድ መብት አለዎት። ሪፖርት ማድረግ አለማድረግን እርስዎ ይወስናሉ።',
  om: 'Miidhaan yoomiyyuu dogoggora keessan miti. Tajaajila fayyaa, gargaarsa seeraa argachuu fi kabajaan qabamuuf mirga qabdu. Gabaasuu fi yeroo gabaastan isin murteessitu.',
  ti: 'ዓመጽ ፈጺሙ ናትኩም ጌጋ ኣይኮነን። ናይ ጥዕና ኣገልግሎት፣ ሕጋዊ ሓገዝን ብኽብሪ ምትሓዝን መሰል ኣለኩም። ጸብጻብ ምቕራብ ዘይምቕራብ ንስኹም ትውስኑ።',
};
const HEALTH: Record<string, string> = {
  en: 'After sexual violence, getting to a health facility within 72 hours helps prevent HIV and pregnancy. Care is available even if you do not report to police.',
  am: 'ከወሲባዊ ጥቃት በኋላ በ72 ሰዓት ውስጥ ጤና ተቋም መድረስ ኤች.አይ.ቪና እርግዝናን ለመከላከል ይረዳል። ለፖሊስ ሪፖርት ባያደርጉም ሕክምና ማግኘት ይችላሉ።',
  om: "Miidhaa saalaa booda sa'aatii 72 keessatti dhaabbata fayyaa geessuun HIV fi ulfa ittisuuf gargaara. Poolisitti gabaasuu baattanis tajaajila argachuu dandeessu.",
  ti: 'ድሕሪ ጾታዊ ዓመጽ ኣብ ውሽጢ 72 ሰዓት ናብ ትካል ጥዕና ምብጻሕ ኤች.ኣይ.ቪን ጥንሲን ንምክልኻል ይሕግዝ። ንፖሊስ ጸብጻብ እንተዘይኣቕረብኩም እውን ክንክን ክትረኽቡ ትኽእሉ።',
};

/** Public page for emergency contacts who receive a location link. Shows minimal data only. */
export function Track() {
  const { token = '' } = useParams();
  const { t, formatDate } = useI18n();
  const [data, setData] = useState<Awaited<ReturnType<typeof emergencyService.track>> | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () =>
      emergencyService
        .track(token)
        .then((d) => alive && setData(d))
        .catch(() => alive && setError(true));
    load();
    const id = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [token]);
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="card p-6 sm:p-8">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <MapPin className="size-6 text-ember-600" /> {t('track.title')}
        </h1>
        {error ? (
          <Alert tone="neutral" className="mt-6" title={t('track.expired')} />
        ) : !data ? (
          <Spinner />
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-lg">{t('track.intro', { name: data.name ?? t('track.someone') })}</p>
            <Alert tone="warning" title={t('track.advice')} />
            {data.location ? (
              <div className="rounded-2xl border border-line bg-linen p-4">
                <p className="text-sm font-semibold text-ink-faint">{t('track.lastSeen')}{data.location.isApproximate ? ` · ${t('sos.approximate')}` : ''}</p>
                {data.location.area && <p className="mt-1 font-medium">{t('sos.manualArea', { area: data.location.area })}</p>}
                {data.location.lat !== null && data.location.lng !== null && (
                  <p className="mt-1 font-mono text-lg">
                    {data.location.lat.toFixed(5)}, {data.location.lng.toFixed(5)}
                  </p>
                )}
                <p className="text-sm text-ink-soft">
                  {formatDate(data.location.capturedAt)}
                  {data.location.accuracyM ? ` · ${t('sos.accuracy', { m: data.location.accuracyM })}` : ''}
                </p>
                {data.location.lat !== null && (
                  <a
                    className="mt-3 inline-flex h-11 items-center rounded-xl bg-plum-700 px-5 font-semibold text-white"
                    href={`https://www.openstreetmap.org/?mlat=${data.location.lat}&mlon=${data.location.lng}#map=17/${data.location.lat}/${data.location.lng}`}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {t('track.openMap')}
                  </a>
                )}
              </div>
            ) : (
              <Alert tone="neutral" title={t('track.noLocation')} />
            )}
            <p className="text-sm text-ink-faint">{t('track.expires', { time: formatDate(data.expiresAt) })}</p>
            <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-xl bg-ember-600 px-5 font-semibold text-white">
              <Phone className="size-4" /> 991
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

/** Clearly-labelled feature-phone simulator (USSD + SMS) using the signed-in user's own number. */
export function Simulator() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [tab, setTab] = useState<'ussd' | 'sms' | 'ivr'>('ussd');
  const [ivrPath, setIvrPath] = useState<string[] | null>(null);
  const [ivrSay, setIvrSay] = useState<{ say: string; gather: boolean } | null>(null);
  const [path, setPath] = useState<string[]>([]);
  const [screen, setScreen] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [input, setInput] = useState('');
  const [sms, setSms] = useState<{ from: 'me' | 'sh'; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ussd = async (next: string[]) => {
    setBusy(true);
    setError(null);
    try {
      const r = await simulatorService.ussd(next.join('*'));
      setPath(next);
      setEnded(r.response.startsWith('END'));
      setScreen(r.response.replace(/^(CON|END) /, ''));
      setInput('');
      setTimeout(() => inputRef.current?.focus(), 50);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const ivr = async (next: string[]) => {
    setBusy(true);
    setError(null);
    try {
      const r = await simulatorService.ivr(next.join('*'));
      setIvrPath(next);
      setIvrSay(r);
      setInput('');
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const sendSms = async () => {
    if (!input.trim()) return;
    const text = input.trim();
    setSms((s) => [...s, { from: 'me', text }]);
    setInput('');
    setBusy(true);
    try {
      const r = await simulatorService.sms(text);
      setSms((s) => [...s, { from: 'sh', text: r.reply }]);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('simulator.title')} intro={t('simulator.intro')} />
      <Alert tone="warning" className="mb-5" title={t('simulator.banner')} />
      {!user?.hasPhone && <Alert tone="info" className="mb-5" title={t('simulator.noPhone')} />}
      <div className="grid gap-8 lg:grid-cols-[22rem_1fr]">
        <div className="mx-auto w-full max-w-[22rem]">
          {/* Feature-phone frame */}
          <div className="rounded-[2.5rem] bg-ink p-4 shadow-[var(--shadow-lift)]">
            <div className="mb-3 flex items-center justify-between px-2 text-xs text-white/60">
              <span className="flex items-center gap-1"><FlaskConical className="size-3" /> {t('common.simulated')}</span>
              <span className="flex items-center gap-1"><WifiOff className="size-3" /> 2G</span>
            </div>
            <div className="min-h-64 rounded-2xl bg-[#c9d8b6] p-4 font-mono text-[0.9rem] leading-snug text-[#1d2a12]" aria-live="polite">
              {tab === 'ivr' ? (
                ivrSay ? <p className="whitespace-pre-wrap">🔊 {ivrSay.say}</p> : <p>{t('simulator2.ivrIntro')}</p>
              ) : tab === 'ussd' ? (
                screen ? (
                  <pre className="whitespace-pre-wrap font-mono">{screen}</pre>
                ) : (
                  <p>*000#</p>
                )
              ) : (
                <ul className="space-y-2">
                  {sms.length === 0 && <li className="opacity-70">{t('simulator.smsPlaceholder')}</li>}
                  {sms.map((m, i) => (
                    <li key={i} className={cx('rounded-lg px-2 py-1.5', m.from === 'me' ? 'ml-6 bg-[#b3c79c]' : 'mr-6 bg-[#dfe9d2]')}>
                      {m.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (tab === 'sms') return sendSms();
                if (tab === 'ivr') {
                  if (!ivrPath || !ivrSay?.gather) return ivr([]);
                  if (input.trim()) return ivr([...ivrPath, input.trim()]);
                  return;
                }
                if (!screen || ended) return ussd([]);
                if (input.trim()) ussd([...path, input.trim()]);
              }}
            >
              <label className="sr-only" htmlFor="sim-input">{t('simulator.input')}</label>
              <input
                id="sim-input"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                inputMode={tab === 'ussd' ? 'numeric' : 'text'}
                disabled={(tab === 'ussd' && (!screen || ended)) || (tab === 'ivr' && (!ivrSay || !ivrSay.gather))}
                placeholder={tab === 'ussd' ? '1' : 'HELP'}
                className="h-11 min-w-0 flex-1 rounded-xl bg-white/10 px-3 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-rose-400 disabled:opacity-40"
              />
              <button type="submit" disabled={busy} className="h-11 rounded-xl bg-rose-400 px-4 font-semibold text-ink disabled:opacity-60">
                {tab === 'sms' ? t('common.send') : tab === 'ivr' ? (!ivrSay?.gather ? t('simulator2.call') : t('simulator.reply')) : !screen || ended ? t('simulator.dial') : t('simulator.reply')}
              </button>
            </form>
            {ended && <p className="mt-2 text-center text-xs text-white/60">{t('simulator.end')}</p>}
          </div>
        </div>
        <div className="space-y-4">
          <div role="tablist" className="inline-flex rounded-xl border border-line bg-white p-1">
            {(['ussd', 'sms', 'ivr'] as const).map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setError(null); }} className={cx('h-10 rounded-lg px-4 text-sm font-semibold', tab === k ? 'bg-plum-700 text-white' : 'text-ink-soft')}>
                {k === 'ussd' ? t('simulator.ussdTab') : k === 'sms' ? t('simulator.smsTab') : t('simulator2.ivrTab')}
              </button>
            ))}
          </div>
          {error && <Alert tone="danger" title={error} />}
          <div className="card space-y-3 p-5 text-sm leading-relaxed text-ink-soft">
            <p className="flex items-center gap-2 font-semibold text-ink"><Smartphone className="size-4" /> USSD / SMS</p>
            <p>{t('about.limits.3')}</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>USSD: language → 1 help · 2 call back · 3 support · 4 anonymous report · 5 report status · 6 safety info.</li>
              <li>SMS: HELP · CALLBACK · REPORT · STATUS &lt;ref&gt; &lt;pin&gt; · INFO · SERVICES · SAFE · CANCEL (also እርዳታ / GARGAARSA / ሓገዝ).</li>
              <li>IVR: language → 1 alert contacts · 2 call back · 3 safety information.</li>
              <li>{t('sos.simulatedNote')}</li>
            </ul>
            <Button variant="outline" size="sm" onClick={() => { setScreen(null); setPath([]); setEnded(false); setSms([]); setIvrPath(null); setIvrSay(null); }}>
              {t('common.retry')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
