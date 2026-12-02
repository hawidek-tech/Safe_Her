import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BookHeart, Building2, CheckCircle2, FileLock2, HandHeart, HeartPulse, Home, Languages, Lock, MapPinned,
  MicOff, Phone, Scale, ShieldCheck, Siren, Smartphone, Sparkles, Users,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { ReadAloud, Tibeb } from '../../components/brand';
import { SERVICE_CATEGORIES } from '../../types';

const CAT_ICONS = {
  HEALTHCARE: <HeartPulse />, LEGAL: <Scale />, COUNSELLING: <HandHeart />, SHELTER: <Home />, CRISIS_CENTRE: <Building2 />,
  SOCIAL_SUPPORT: <Users />, EMERGENCY: <Siren />,
};

function HeroVisual() {
  const { t } = useI18n();
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden>
      <div className="absolute -inset-6 rounded-[2.5rem] bg-[radial-gradient(circle_at_30%_20%,var(--color-saffron-100),transparent_60%),radial-gradient(circle_at_80%_90%,var(--color-juniper-100),transparent_55%)]" />
      <div className="relative rounded-[2rem] border border-line bg-white p-5 shadow-[var(--shadow-lift)]">
        <div className="mb-5 flex items-center justify-between">
          <span className="text-sm font-semibold text-ink">{t('sos.activeTitle')}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-bg px-2.5 py-1 text-xs font-semibold text-ok">
            <span className="pulse-dot size-1.5 rounded-full bg-ok" /> {t('sos.status.DELIVERED')}
          </span>
        </div>
        <div className="mx-auto mb-5 grid size-28 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,var(--color-ember-500),var(--color-ember-700))] text-3xl font-extrabold tracking-wider text-white shadow-[0_12px_30px_-8px_rgb(143_42_28/0.55)]">
          SOS
        </div>
        <ul className="space-y-2.5 text-sm">
          {[
            ['Selam', 'SMS', 'DELIVERED', 'bg-ok-bg text-ok'],
            ['Hanna', 'SMS', 'SENT', 'bg-info-bg text-info'],
          ].map(([n, c, s, cls]) => (
            <li key={n} className="flex items-center justify-between rounded-xl bg-linen px-3 py-2.5">
              <span className="flex items-center gap-2 font-medium text-ink">
                <span className="grid size-7 place-items-center rounded-full bg-juniper-100 text-xs font-bold text-juniper-800">{n[0]}</span>
                {n} <span className="text-ink-faint">· {c}</span>
              </span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{t(`sos.attempt.${s}`)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-dashed border-juniper-200 px-3 py-2.5 text-xs text-juniper-800">
          <MapPinned className="size-4 shrink-0" /> {t('sos.locationSharingUntil', { time: '21:40' })}
        </div>
      </div>
      <div className="absolute -bottom-5 -left-4 hidden rounded-2xl border border-line bg-white px-4 py-3 text-sm shadow-[var(--shadow-soft)] sm:flex sm:items-center sm:gap-2">
        <Lock className="size-4 text-juniper-600" /> <span className="font-medium">{t('landing.privacy.p1')}</span>
      </div>
    </div>
  );
}

export default function Landing() {
  const { t } = useI18n();
  const features = [
    { k: 'sos', icon: <Siren />, tone: 'bg-ember-50 text-ember-600' },
    { k: 'report', icon: <FileLock2 />, tone: 'bg-juniper-50 text-juniper-700' },
    { k: 'directory', icon: <BadgeCheck />, tone: 'bg-juniper-50 text-juniper-700' },
    { k: 'referral', icon: <HandHeart />, tone: 'bg-saffron-50 text-saffron-700' },
    { k: 'language', icon: <Languages />, tone: 'bg-juniper-50 text-juniper-700' },
    { k: 'offline', icon: <Smartphone />, tone: 'bg-juniper-50 text-juniper-700' },
  ];
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pb-24 lg:pt-20">
          <div className="fade-up">
            <p className="eyebrow mb-4 inline-flex items-center gap-2">
              <Sparkles className="size-3.5" /> {t('landing.eyebrow')}
            </p>
            <h1 className="text-[2.6rem] font-semibold leading-[1.05] text-ink sm:text-6xl">{t('landing.title')}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">{t('landing.subtitle')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="inline-flex h-13 items-center gap-2 rounded-xl bg-juniper-700 px-6 font-semibold text-white shadow-sm hover:bg-juniper-800">
                {t('landing.ctaStart')} <ArrowRight className="size-4" />
              </Link>
              <Link to="/safety" className="inline-flex h-13 items-center gap-2 rounded-xl border border-line bg-white px-6 font-semibold text-ink hover:border-juniper-300">
                <BookHeart className="size-4 text-juniper-600" /> {t('landing.ctaSafety')}
              </Link>
            </div>
            <ReadAloud className="mt-4 -ml-2" text={`${t('landing.title')} ${t('landing.subtitle')} ${t('landing.dangerTitle')} ${t('landing.dangerBody')}`} />
          </div>
          <HeroVisual />
        </div>
      </section>

      {/* Danger banner */}
      <section aria-labelledby="danger" className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 rounded-3xl border border-ember-100 bg-ember-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-ember-600">
              <Phone className="size-5" />
            </span>
            <div>
              <h2 id="danger" className="font-sans text-lg font-bold tracking-normal text-ember-700">{t('landing.dangerTitle')}</h2>
              <p className="mt-1 max-w-2xl text-ink-soft">{t('landing.dangerBody')}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <a href="tel:991" className="inline-flex h-11 items-center gap-2 rounded-xl bg-ember-600 px-5 font-semibold text-white hover:bg-ember-700">
              <Phone className="size-4" /> 991
            </a>
            <a href="tel:907" className="inline-flex h-11 items-center gap-2 rounded-xl border border-ember-100 bg-white px-5 font-semibold text-ember-700">
              907
            </a>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-semibold sm:text-4xl">{t('landing.featuresTitle')}</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <article key={f.k} className="card p-6 transition-shadow hover:shadow-[var(--shadow-lift)]">
              <span className={`mb-4 grid size-11 place-items-center rounded-xl [&_svg]:size-5 ${f.tone}`}>{f.icon}</span>
              <h3 className="font-sans text-lg font-semibold tracking-normal">{t(`landing.features.${f.k}.title`)}</h3>
              <p className="mt-1.5 leading-relaxed text-ink-soft">{t(`landing.features.${f.k}.body`)}</p>
            </article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-sand/70">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-semibold sm:text-4xl">{t('landing.howTitle')}</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {(['one', 'two', 'three'] as const).map((k, i) => (
              <li key={k} className="relative rounded-3xl bg-white p-7 shadow-[var(--shadow-soft)]">
                <span className="font-display text-5xl font-semibold text-saffron-400">{i + 1}</span>
                <h3 className="mt-3 font-sans text-lg font-semibold tracking-normal">{t(`landing.how.${k}.title`)}</h3>
                <p className="mt-1.5 leading-relaxed text-ink-soft">{t(`landing.how.${k}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-3xl font-semibold sm:text-4xl">{t('landing.categoriesTitle')}</h2>
          <Link to="/services" className="inline-flex items-center gap-1.5 font-semibold text-juniper-700 hover:underline">
            {t('nav.services')} <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          {SERVICE_CATEGORIES.map((c) => (
            <Link key={c} to={`/services?category=${c}`} className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 font-medium text-ink transition-colors hover:border-juniper-300 hover:bg-juniper-50 [&_svg]:size-5 [&_svg]:text-juniper-600">
              {CAT_ICONS[c]} {t(`services.category.${c}`)}
            </Link>
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="overflow-hidden rounded-[2rem] bg-juniper-800 text-white">
          <Tibeb />
          <div className="grid gap-10 p-8 sm:p-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <ShieldCheck className="size-10 text-saffron-400" />
              <h2 className="mt-4 text-3xl font-semibold text-white sm:text-4xl">{t('landing.privacyTitle')}</h2>
              <Link to="/privacy" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-saffron-100 hover:underline">
                {t('nav.privacy')} <ArrowRight className="size-4" />
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {[
                ['p1', <Lock key="a" />],
                ['p2', <FileLock2 key="b" />],
                ['p3', <MapPinned key="c" />],
                ['p4', <MicOff key="d" />],
              ].map(([k, icon]) => (
                <li key={k as string} className="rounded-2xl bg-white/8 p-5 ring-1 ring-white/10">
                  <span className="text-saffron-400 [&_svg]:size-5">{icon}</span>
                  <p className="mt-3 leading-relaxed text-juniper-50">{t(`landing.privacy.${k}`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-3xl px-4 pt-20 text-center sm:px-6">
        <h2 className="text-3xl font-semibold sm:text-4xl">{t('landing.ctaBottomTitle')}</h2>
        <p className="mt-3 text-lg text-ink-soft">{t('landing.ctaBottomBody')}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/register" className="inline-flex h-13 items-center gap-2 rounded-xl bg-juniper-700 px-6 font-semibold text-white hover:bg-juniper-800">
            <CheckCircle2 className="size-4" /> {t('landing.ctaStart')}
          </Link>
          <Link to="/about" className="inline-flex h-13 items-center rounded-xl px-6 font-semibold text-juniper-700 hover:bg-juniper-50">
            {t('common.learnMore')}
          </Link>
        </div>
      </section>
    </div>
  );
}
