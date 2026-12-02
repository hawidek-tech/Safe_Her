import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Compass } from 'lucide-react';
import { useI18n } from '../../i18n';
import { ReadAloud } from '../../components/brand';
import { PageHeader } from '../../components/ui';

export function About() {
  const { t, raw } = useI18n();
  const principles = raw<string[]>('about.principles');
  const limits = raw<string[]>('about.limits');
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <PageHeader eyebrow={t('app.tagline')} title={t('about.title')} intro={t('about.lead')} />
      <ReadAloud text={[t('about.lead'), ...principles, ...limits].join('. ')} className="-ml-2 mb-6" />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-6">
          <h2 className="mb-4 text-2xl font-semibold">{t('about.principlesTitle')}</h2>
          <ul className="space-y-3">
            {principles.map((p) => (
              <li key={p} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-juniper-600" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card border-saffron-100 bg-saffron-50/60 p-6">
          <h2 className="mb-4 text-2xl font-semibold">{t('about.limitsTitle')}</h2>
          <ul className="space-y-3">
            {limits.map((p) => (
              <li key={p} className="flex gap-3">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-saffron-700" aria-hidden />
                <span className="text-ink-soft">{p}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function Privacy() {
  const { t, raw } = useI18n();
  const sections = raw<{ h: string; p: string }[]>('privacy.sections');
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <PageHeader title={t('privacy.title')} intro={t('privacy.updated')} />
      <ReadAloud text={sections.map((s) => `${s.h}. ${s.p}`).join(' ')} className="-ml-2 mb-6" />
      <div className="space-y-4">
        {sections.map((s) => (
          <section key={s.h} className="card p-6">
            <h2 className="font-sans text-lg font-semibold tracking-normal">{s.h}</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">{s.p}</p>
          </section>
        ))}
        <p className="rounded-2xl bg-sand p-5 text-sm text-ink-soft">{t('quickExit.note')}</p>
      </div>
    </div>
  );
}

export function NotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <Compass className="size-12 text-juniper-500" aria-hidden />
      <h1 className="mt-4 text-3xl font-semibold">{t('errors.notFound')}</h1>
      <p className="mt-2 text-ink-soft">{t('errors.notFoundBody')}</p>
      <Link to="/" className="mt-6 inline-flex h-11 items-center rounded-xl bg-juniper-700 px-5 font-semibold text-white">
        {t('nav.home')}
      </Link>
    </div>
  );
}
