import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BookHeart, Check, FileLock2, HandHeart, HeartHandshake, Languages, Lock, MapPinned, MicOff,
  Phone, ShieldCheck, Siren, Smartphone, Sparkles, UsersRound,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { ReadAloud, Tibeb } from '../../components/brand';
import { SERVICE_CATEGORIES } from '../../types';
import { CATEGORY_ICONS } from '../../components/categoryIcons';
import { useIsDemo } from '../../contexts/SystemContext';

/** Abstract, non-literal illustration: overlapping circles = community and support. No victim imagery. */
function HeroArt() {
  return (
    <svg viewBox="0 0 420 380" className="h-auto w-full max-w-md" aria-hidden>
      <defs>
        <radialGradient id="ga" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="var(--color-rose-100)" />
          <stop offset="1" stopColor="var(--color-rose-400)" />
        </radialGradient>
        <radialGradient id="gb" cx="40%" cy="35%" r="80%">
          <stop offset="0" stopColor="var(--color-plum-300)" />
          <stop offset="1" stopColor="var(--color-plum-700)" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="170" r="130" fill="url(#gb)" opacity="0.92" />
      <circle cx="270" cy="200" r="110" fill="url(#ga)" opacity="0.85" />
      <circle cx="220" cy="120" r="60" fill="var(--color-plum-50)" opacity="0.9" />
      <path d="M190 120c0-17 13-30 30-30s30 13 30 30v40h-60z" fill="none" stroke="var(--color-plum-700)" strokeWidth="7" strokeLinecap="round" />
      <circle cx="220" cy="128" r="9" fill="var(--color-rose-500)" />
      <g fill="var(--color-linen)" opacity="0.9">
        <circle cx="95" cy="250" r="5" />
        <circle cx="330" cy="290" r="4" />
        <circle cx="340" cy="120" r="6" />
      </g>
    </svg>
  );
}

function EntryCard({ to, icon, title, body, tone, cta }: { to: string; icon: React.ReactNode; title: string; body: string; tone: string; cta?: boolean }) {
  return (
    <Link
      to={to}
      className={`group flex items-start gap-4 rounded-2xl border p-5 transition-shadow hover:shadow-[var(--shadow-lift)] ${cta ? 'border-ember-100 bg-ember-50' : 'border-line bg-white'}`}
    >
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl [&_svg]:size-5 ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 font-semibold text-ink">
          {title} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
        <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft">{body}</span>
      </span>
    </Link>
  );
}

export default function Landing() {
  const { t, raw } = useI18n();
  const isDemo = useIsDemo();
  const features = [
    { k: 'sos', icon: <Siren />, tone: 'bg-ember-50 text-ember-600' },
    { k: 'report', icon: <FileLock2 />, tone: 'bg-plum-50 text-plum-700' },
    { k: 'directory', icon: <BadgeCheck />, tone: 'bg-ok-bg text-ok' },
    { k: 'referral', icon: <HandHeart />, tone: 'bg-rose-50 text-rose-700' },
    { k: 'language', icon: <Languages />, tone: 'bg-plum-50 text-plum-700' },
    { k: 'offline', icon: <Smartphone />, tone: 'bg-plum-50 text-plum-700' },
  ];
  const steps = raw<string[]>('landing2.reportSteps');
  const rights = raw<string[]>('landing2.rights');
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top_right,var(--color-plum-50),transparent_55%)]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-10 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:pb-20 lg:pt-16">
          <div className="fade-up">
            <p className="eyebrow mb-4 inline-flex items-center gap-2">
              <Sparkles className="size-3.5" /> {t('landing.eyebrow')}
            </p>
            <h1 className="text-[2.5rem] font-semibold leading-[1.06] text-ink sm:text-6xl">{t('landing.title')}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">{t('landing.subtitle')}</p>
            <ReadAloud className="-ml-2 mt-3" text={`${t('landing.title')} ${t('landing.subtitle')} ${t('landing.dangerTitle')} ${t('landing.dangerBody')}`} />
            {/* Simple Help: one tap, no account needed. */}
            <section aria-labelledby="simple-help" className="mt-6 lg:max-w-xl">
              <h2 id="simple-help" className="font-sans text-xl font-bold tracking-normal text-ink">{t('simpleHelp.title')}</h2>
              <p className="mb-3 text-sm text-ink-faint">{t('simpleHelp.intro')}</p>
              <div className="grid gap-3">
                <EntryCard to="/get-help#danger" cta icon={<Siren />} tone="bg-white text-ember-600" title={t('simpleHelp.danger')} body={t('simpleHelp.dangerBody')} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <EntryCard to="/report" icon={<FileLock2 />} tone="bg-plum-50 text-plum-700" title={t('simpleHelp.report')} body={t('simpleHelp.reportBody')} />
                  <EntryCard to="/get-help#unsafe" icon={<Lock />} tone="bg-plum-50 text-plum-700" title={t('simpleHelp.unsafe')} body={t('simpleHelp.unsafeBody')} />
                  <EntryCard to="/get-help#talk" icon={<HeartHandshake />} tone="bg-rose-50 text-rose-700" title={t('simpleHelp.talk')} body={t('simpleHelp.talkBody')} />
                  <EntryCard to="/help-nearby" icon={<MapPinned />} tone="bg-ok-bg text-ok" title={t('simpleHelp.near')} body={t('simpleHelp.nearBody')} />
                </div>
              </div>
            </section>
            {/* GBV Awareness: open to everyone, no account needed. Reuses the existing /learn page. */}
            <div className="mt-3 lg:max-w-xl">
              <EntryCard to="/learn" icon={<BookHeart />} tone="bg-rose-50 text-rose-700" title={t('simpleHelp.learnTitle')} body={t('simpleHelp.learnBody')} />
            </div>
          </div>
          <div className="hidden justify-center lg:flex">
            <HeroArt />
          </div>
        </div>
      </section>

      {/* In danger */}
      <section aria-labelledby="danger" className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 rounded-3xl border border-ember-100 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ember-50 text-ember-600">
              <Phone className="size-5" />
            </span>
            <div>
              <h2 id="danger" className="font-sans text-lg font-bold tracking-normal text-ember-700">{t('landing.dangerTitle')}</h2>
              <p className="mt-1 max-w-2xl text-ink-soft">{t('landing.dangerBody')}</p>
            </div>
          </div>
          <div className="sm:max-w-[16rem]">
            <div className="flex gap-2">
              <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-xl bg-ember-600 px-5 font-semibold text-white hover:bg-ember-700"><Phone className="size-4" /> 991</a>
              <a href="tel:907" className="inline-flex h-11 items-center gap-2 rounded-xl border border-ember-100 bg-white px-5 font-semibold text-ember-700">907</a>
            </div>
            <p className="mt-2 text-xs text-ink-faint">{t('safety.numbersNote')}</p>
          </div>
        </div>
      </section>

      {/* Who it's for */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <h2 className="text-3xl font-semibold sm:text-4xl">{t('landing2.whoTitle')}</h2>
            <p className="mt-4 text-lg leading-relaxed text-ink-soft">{t('landing2.whoBody')}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {features.map((f) => (
              <article key={f.k} className="card p-5">
                <span className={`mb-3 grid size-10 place-items-center rounded-xl [&_svg]:size-5 ${f.tone}`}>{f.icon}</span>
                <h3 className="font-sans text-base font-semibold tracking-normal">{t(`landing.features.${f.k}.title`)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{t(`landing.features.${f.k}.body`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Reporting + rights */}
      <section className="bg-sand/70">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div className="card p-7">
            <h2 className="flex items-center gap-3 text-2xl font-semibold"><Lock className="size-6 text-plum-600" /> {t('landing2.reportTitle')}</h2>
            <ol className="mt-5 space-y-4">
              {steps.map((s, i) => (
                <li key={s} className="flex gap-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-plum-700 font-semibold text-white">{i + 1}</span>
                  <span className="pt-1 leading-relaxed">{s}</span>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link to="/report" className="inline-flex h-11 items-center gap-2 rounded-xl bg-plum-700 px-5 font-semibold text-white hover:bg-plum-800">{t('nav.reportPublic')}</Link>
              <Link to="/report/track" className="inline-flex h-11 items-center rounded-xl px-4 font-semibold text-plum-700 hover:bg-plum-50">{t('nav.trackReport')}</Link>
            </div>
          </div>
          <div className="card border-rose-100 bg-rose-50/50 p-7">
            <h2 className="flex items-center gap-3 text-2xl font-semibold"><ShieldCheck className="size-6 text-rose-700" /> {t('landing2.rightsTitle')}</h2>
            <ul className="mt-5 space-y-3">
              {rights.map((r) => (
                <li key={r} className="flex gap-3 leading-relaxed"><Check className="mt-1 size-4 shrink-0 text-ok" aria-hidden />{r}</li>
              ))}
            </ul>
            <ReadAloud className="-ml-2 mt-4" text={rights.join(' ')} />
          </div>
        </div>
      </section>

      {/* Directory */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-3xl font-semibold sm:text-4xl">{t('landing.categoriesTitle')}</h2>
          <div className="flex gap-4">
            <Link to="/help-nearby" className="inline-flex items-center gap-1.5 font-semibold text-plum-700 hover:underline"><MapPinned className="size-4" />{t('nav.nearby')}</Link>
            <Link to="/services" className="inline-flex items-center gap-1.5 font-semibold text-plum-700 hover:underline">{t('nav.services')} <ArrowRight className="size-4" /></Link>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          {SERVICE_CATEGORIES.map((c) => (
            <Link key={c} to={`/services?category=${c}`} className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 font-medium text-ink transition-colors hover:border-plum-300 hover:bg-plum-50 [&_svg]:size-5 [&_svg]:text-plum-600">
              {CATEGORY_ICONS[c]} {t(`services.category.${c}`)}
            </Link>
          ))}
        </div>
      </section>

      {/* Learning: GBV awareness + SafeHer Kids */}
      <section className="mx-auto mb-6 grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-2">
        <Link to="/learn" className="card group p-7 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <BookHeart className="size-8 text-plum-600" />
          <h2 className="mt-3 text-2xl font-semibold">{t('learn.title')}</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">{t('learn.intro')}</p>
          <span className="mt-4 inline-flex items-center gap-1.5 font-semibold text-plum-700">{t('nav.learn')} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
        <Link to="/kids" className="card group bg-rose-50/50 p-7 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <span className="text-3xl" aria-hidden>🌈⭐</span>
          <h2 className="mt-3 text-2xl font-semibold">{t('kids.title')} — {t('kids.tagline')}</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">{t('kids.intro')}</p>
          <span className="mt-4 inline-flex items-center gap-1.5 font-semibold text-plum-700">{t('nav.kids')} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      </section>

      {/* Feature phones + organisations */}
      <section className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-2">
        <div className="card p-7">
          <Smartphone className="size-8 text-plum-600" />
          <h2 className="mt-3 text-2xl font-semibold">{t('landing2.phoneTitle')}</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">{t('landing2.phoneBody')}</p>
          {/* Placeholder codes are shown only in demo mode and labelled: they do not work on real phones (launch audit). */}
          {isDemo && (
            <>
              <p className="mt-4 text-sm font-semibold text-warn">{t('basicPhone.simulatorOnly')}</p>
              <div className="mt-2 flex flex-wrap gap-2 font-mono text-sm">
                {['*000#', 'SMS: HELP', 'SMS: REPORT', 'SMS: CALLBACK'].map((x) => <span key={x} className="rounded-lg bg-plum-50 px-3 py-1.5 text-plum-800">{x}</span>)}
              </div>
            </>
          )}
        </div>
        <div className="card p-7">
          <UsersRound className="size-8 text-rose-700" />
          <h2 className="mt-3 text-2xl font-semibold">{t('landing2.orgTitle')}</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">{t('landing2.orgBody')}</p>
          <Link to="/responders/apply" className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 font-semibold text-ink hover:border-plum-300">
            {t('landing2.orgCta')} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* Privacy promises */}
      <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-[2rem] bg-plum-800 text-white">
          <Tibeb />
          <div className="grid gap-10 p-8 sm:p-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <ShieldCheck className="size-10 text-rose-400" />
              <h2 className="mt-4 text-3xl font-semibold text-white sm:text-4xl">{t('landing.privacyTitle')}</h2>
              <Link to="/privacy" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-rose-100 hover:underline">{t('nav.privacy')} <ArrowRight className="size-4" /></Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {([['p1', <Lock key="a" />], ['p2', <FileLock2 key="b" />], ['p3', <MapPinned key="c" />], ['p4', <MicOff key="d" />]] as const).map(([k, icon]) => (
                <li key={k} className="rounded-2xl bg-white/8 p-5 ring-1 ring-white/10">
                  <span className="text-rose-400 [&_svg]:size-5">{icon}</span>
                  <p className="mt-3 leading-relaxed text-plum-50">{t(`landing.privacy.${k}`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-3xl px-4 pt-16 text-center sm:px-6">
        <h2 className="text-3xl font-semibold sm:text-4xl">{t('landing.ctaBottomTitle')}</h2>
        <p className="mt-3 text-lg text-ink-soft">{t('landing.ctaBottomBody')}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/register" className="inline-flex h-13 items-center gap-2 rounded-xl bg-plum-700 px-6 font-semibold text-white hover:bg-plum-800">{t('landing.ctaStart')}</Link>
          <Link to="/safety" className="inline-flex h-13 items-center gap-2 rounded-xl border border-line bg-white px-6 font-semibold text-ink hover:border-plum-300"><BookHeart className="size-4 text-plum-600" /> {t('landing.ctaSafety')}</Link>
        </div>
      </section>
    </div>
  );
}
