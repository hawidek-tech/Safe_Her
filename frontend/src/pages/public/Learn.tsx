import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookHeart, Check, ChevronDown, Info, RotateCcw, Scale, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { awarenessFor, type AwarenessContent } from '../../content/awareness';
import { Alert, Button, PageHeader, cx } from '../../components/ui';
import { ReadAloud } from '../../components/brand';

function Block({ id, title, intro, read, children }: { id: string; title: string; intro?: string; read: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
      <h2 id={`${id}-h`} className="text-2xl font-semibold sm:text-3xl">{title}</h2>
      {intro && <p className="mt-2 max-w-3xl leading-relaxed text-ink-soft">{intro}</p>}
      <ReadAloud className="-ml-2 mt-1" text={`${title}. ${intro ?? ''} ${read}`} />
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TypeCard({ item }: { item: AwarenessContent['types'][number] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <article className="card flex flex-col p-5">
      <span className="text-3xl" aria-hidden>{item.emoji}</span>
      <h3 className="mt-2 font-sans text-lg font-semibold tracking-normal">{item.title}</h3>
      <p className="mt-1 flex-1 leading-relaxed text-ink-soft">{item.body}</p>
      <button type="button" aria-expanded={open} aria-controls={`ex-${item.id}`} onClick={() => setOpen((v) => !v)} className="mt-3 inline-flex items-center gap-1 self-start rounded-lg px-2 py-1 -ml-2 text-sm font-semibold text-plum-700 hover:bg-plum-50">
        {open ? t('learn.hideExample') : t('learn.showExample')}
        <ChevronDown className={cx('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <p id={`ex-${item.id}`} className="mt-2 rounded-xl bg-linen px-4 py-3 text-sm leading-relaxed"><strong>{t('learn.example')}:</strong> {item.example}</p>}
    </article>
  );
}

/** True/false quiz. Answers live only in component state — nothing is recorded or sent. */
function Quiz({ items }: { items: AwarenessContent['quiz'] }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const done = i >= items.length;
  if (done) {
    return (
      <div className="card p-6 text-center">
        <p className="text-lg font-semibold" role="status">{t('learn.score', { n: score, total: items.length })}</p>
        <Button className="mt-4" variant="soft" icon={<RotateCcw className="size-4" />} onClick={() => { setI(0); setScore(0); setPicked(null); }}>{t('learn.restart')}</Button>
      </div>
    );
  }
  const q = items[i];
  const answer = (v: boolean) => {
    if (picked !== null) return;
    setPicked(v);
    if (v === q.answer) setScore((s) => s + 1);
  };
  return (
    <div className="card p-6">
      <p className="text-sm font-semibold text-ink-faint">{i + 1} / {items.length}</p>
      <p className="mt-2 text-lg font-semibold leading-relaxed">{q.q}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {([true, false] as const).map((v) => (
          <Button key={String(v)} size="lg" variant={picked === v ? 'primary' : 'outline'} disabled={picked !== null && picked !== v} onClick={() => answer(v)}>
            {v ? t('learn.trueLabel') : t('learn.falseLabel')}
          </Button>
        ))}
      </div>
      {picked !== null && (
        <div role="status" className={cx('mt-4 flex gap-2 rounded-xl px-4 py-3', picked === q.answer ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>
          {picked === q.answer ? <Check className="mt-0.5 size-5 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-5 shrink-0" aria-hidden />}
          <span><strong>{picked === q.answer ? t('learn.correct') : t('learn.notQuite')}</strong> <span className="text-ink">{q.explain}</span></span>
        </div>
      )}
      {picked !== null && <Button className="mt-4" onClick={() => { setI(i + 1); setPicked(null); }}>{t('learn.next')}</Button>}
    </div>
  );
}

function Scenario({ s }: { s: AwarenessContent['scenarios'][number] }) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="card p-6">
      <p className="text-lg leading-relaxed">{s.situation}</p>
      <ul className="mt-4 space-y-2">
        {s.options.map((o, idx) => (
          <li key={o.text}>
            <button type="button" aria-pressed={picked === idx} onClick={() => setPicked(idx)} className={cx('w-full rounded-xl border px-4 py-3 text-left font-medium', picked === idx ? (o.good ? 'border-ok bg-ok-bg' : 'border-warn bg-warn-bg') : 'border-line bg-white hover:border-plum-300')}>
              {o.text}
            </button>
            {picked === idx && (
              <p role="status" className={cx('mt-1 flex gap-2 px-2 text-sm', o.good ? 'text-ok' : 'text-warn')}>
                {o.good ? <Check className="size-4 shrink-0" aria-hidden /> : <X className="size-4 shrink-0" aria-hidden />}{o.feedback}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Know Your Rights. Know Your Safety." — public, bundled, no tracking of what is read. */
export default function Learn() {
  const { t, lang } = useI18n();
  const { content: c, fallback } = awarenessFor(lang);
  const toc = [
    ['what', t('learn.whatTitle')], ['signs', t('learn.signsTitle')], ['prevent', t('learn.preventTitle')],
    ['after', t('learn.afterTitle')], ['rights', t('learn.rightsTitle')], ['quiz', t('learn.quizTitle')],
  ];
  return (
    <div className="mx-auto max-w-5xl space-y-14 px-4 py-10 sm:px-6">
      <div>
        <PageHeader title={t('learn.title')} intro={t('learn.intro')} />
        <div className="space-y-3">
          {fallback && <Alert tone="info" title={t('learn.englishOnly')} />}
          <p className="text-sm text-ink-faint">{t('learn.privacyNote')} {t('learn.reviewNote')}</p>
        </div>
        <nav aria-label={t('learn.jump')} className="mt-5 flex flex-wrap gap-2">
          {toc.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-medium hover:border-plum-300 hover:bg-plum-50">{label}</a>
          ))}
        </nav>
      </div>

      <Block id="what" title={t('learn.whatTitle')} intro={t('learn.whatIntro')} read={c.types.map((x) => `${x.title}. ${x.body}`).join(' ')}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {c.types.map((x) => <TypeCard key={x.id} item={x} />)}
        </div>
      </Block>

      <Block id="signs" title={t('learn.signsTitle')} intro={t('learn.signsIntro')} read={c.signs.map((x) => x.text).join(' ')}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {c.signs.map((x) => (
            <li key={x.text} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4"><span className="text-2xl" aria-hidden>{x.emoji}</span><span className="leading-relaxed">{x.text}</span></li>
          ))}
        </ul>
      </Block>

      <Block id="prevent" title={t('learn.preventTitle')} read={c.prevent.map((x) => x.text).join(' ')}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {c.prevent.map((x) => (
            <li key={x.text} className="flex items-start gap-3 rounded-2xl bg-plum-50 p-4"><span className="text-2xl" aria-hidden>{x.emoji}</span><span className="leading-relaxed">{x.text}</span></li>
          ))}
        </ul>
      </Block>

      <Block id="after" title={t('learn.afterTitle')} intro={t('learn.afterIntro')} read={c.after.join(' ')}>
        <ol className="space-y-3">
          {c.after.map((s, i) => (
            <li key={s} className="flex gap-4"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-plum-700 font-semibold text-white">{i + 1}</span><span className="pt-1 leading-relaxed">{s}</span></li>
          ))}
        </ol>
        <p className="mt-6 flex items-center gap-3 rounded-2xl bg-rose-50 px-5 py-4 text-lg font-semibold text-rose-700">
          <BookHeart className="size-6 shrink-0" aria-hidden /> {t('getHelp.notYourFault')}
        </p>
      </Block>

      <Block id="rights" title={t('learn.rightsTitle')} read={c.rights.map((r) => `${r.title}. ${r.body}`).join(' ')}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {c.rights.map((r) => (
            <li key={r.title} className="card p-5">
              <h3 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal"><Scale className="size-5 text-plum-600" aria-hidden />{r.title}</h3>
              <p className="mt-1 leading-relaxed text-ink-soft">{r.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-faint">{t('learn.legalNote')}</p>
      </Block>

      <section id="quiz" aria-labelledby="quiz-h" className="scroll-mt-24 space-y-6">
        <h2 id="quiz-h" className="text-2xl font-semibold sm:text-3xl">{t('learn.quizTitle')}</h2>
        <Quiz items={c.quiz} />
        <h3 className="text-xl font-semibold">{t('learn.scenarioTitle')}</h3>
        <div className="grid gap-4 lg:grid-cols-2">
          {c.scenarios.map((s) => <Scenario key={s.situation} s={s} />)}
        </div>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/services" className="inline-flex h-12 items-center rounded-xl bg-plum-700 px-6 font-semibold text-white hover:bg-plum-800">{t('learn.findHelp')}</Link>
        <Link to="/report" className="inline-flex h-12 items-center rounded-xl border border-line bg-white px-6 font-semibold hover:border-plum-300">{t('learn.reportCta')}</Link>
        <Link to="/kids" className="inline-flex h-12 items-center rounded-xl px-5 font-semibold text-plum-700 hover:bg-plum-50">{t('nav.kids')}</Link>
      </div>
    </div>
  );
}
