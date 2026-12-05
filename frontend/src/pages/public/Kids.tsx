import { useMemo, useState } from 'react';
import { ArrowLeft, HeartHandshake, Plus, RotateCcw, Star, Trash2, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { GAME_EMOJI, GAME_IDS, kidsFor, rewardsFor, type AgeGroup, type GameId, type Question } from '../../content/kids';
import { Alert, Button, cx } from '../../components/ui';
import { ReadAloud } from '../../components/brand';

/**
 * Private progress, on this device only: the chosen age range and which games were finished.
 * No names, no answers, no free text, never sent to the server.
 */
const STORE = 'sh_kids';
interface Progress { age: AgeGroup | null; done: GameId[] }
function load(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Progress>;
    return { age: p.age && ['young', 'middle', 'teen'].includes(p.age) ? p.age : null, done: (p.done ?? []).filter((g) => GAME_IDS.includes(g)) };
  } catch {
    return { age: null, done: [] };
  }
}
function save(p: Progress) {
  try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* storage unavailable: progress just isn't kept */ }
}

/** One question at a time; a wrong choice gets a gentle explanation and the child can try again. */
function ChoiceGame({ questions, onFinish }: { questions: Question[]; onFinish: () => void }) {
  const { t } = useI18n();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const q = questions[i];
  const opt = picked !== null ? q.options[picked] : null;
  const last = i === questions.length - 1;
  return (
    <div className="card p-6 sm:p-8">
      <p className="text-sm font-semibold text-ink-faint">{t('kids.question', { n: i + 1, total: questions.length })}</p>
      <div className="mt-3 flex items-start gap-4">
        <span className="text-5xl" aria-hidden>{q.emoji}</span>
        <p className="pt-2 text-xl font-semibold leading-relaxed">{q.prompt}</p>
      </div>
      <ReadAloud className="-ml-2 mt-2" text={`${q.prompt} ${q.options.map((o) => o.text).join('. ')}`} />
      <ul className="mt-4 grid gap-3">
        {q.options.map((o, idx) => (
          <li key={o.text}>
            <button
              type="button"
              aria-pressed={picked === idx}
              disabled={!!opt?.good}
              onClick={() => setPicked(idx)}
              className={cx(
                'min-h-14 w-full rounded-2xl border-2 px-5 py-3 text-left text-lg font-semibold transition-colors',
                picked === idx ? (o.good ? 'border-ok bg-ok-bg' : 'border-warn bg-warn-bg') : 'border-line bg-white hover:border-plum-300',
              )}
            >
              {o.text}
            </button>
          </li>
        ))}
      </ul>
      {opt && (
        <p role="status" className={cx('mt-4 rounded-2xl px-5 py-4 text-lg leading-relaxed', opt.good ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>
          {opt.feedback}
        </p>
      )}
      {opt?.good && (
        <Button size="lg" className="mt-4" onClick={() => (last ? onFinish() : (setI(i + 1), setPicked(null)))}>
          {last ? t('kids.finish') : t('kids.next')}
        </Button>
      )}
    </div>
  );
}

function PlanBuilder({ onFinish }: { onFinish: () => void }) {
  const { t } = useI18n();
  const fields = ['planAdults', 'planBackup', 'planPlaces', 'planFeel'] as const;
  const [plan, setPlan] = useState<Record<(typeof fields)[number], string[]>>({ planAdults: [], planBackup: [], planPlaces: [], planFeel: [] });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const add = (f: (typeof fields)[number]) => {
    const v = (drafts[f] ?? '').trim();
    if (!v) return;
    setPlan((p) => ({ ...p, [f]: [...p[f], v] }));
    setDrafts((d) => ({ ...d, [f]: '' }));
  };
  return (
    <div className="space-y-5">
      <Alert tone="warning" title={t('kids.planNoPersonal')} />
      <p className="text-ink-soft">{t('kids.planNotSaved')}</p>
      {fields.map((f) => (
        <div key={f} className="card p-5">
          <label htmlFor={`plan-${f}`} className="text-lg font-semibold">{t(`kids.${f}`)}</label>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(f); }}>
            <input id={`plan-${f}`} maxLength={40} autoComplete="off" value={drafts[f] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [f]: e.target.value }))} className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-4 text-lg" />
            <Button type="submit" size="lg" variant="soft" icon={<Plus className="size-5" />}>{t('kids.addItem')}</Button>
          </form>
          {plan[f].length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {plan[f].map((v, i) => (
                <li key={`${v}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-plum-50 py-1 pl-4 pr-1 font-medium">
                  {v}
                  <button type="button" aria-label={`${t('kids.remove')} ${v}`} onClick={() => setPlan((p) => ({ ...p, [f]: p[f].filter((_, j) => j !== i) }))} className="grid size-8 place-items-center rounded-full hover:bg-plum-100">
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <Button size="lg" onClick={onFinish} disabled={plan.planAdults.length === 0}>{t('kids.finish')}</Button>
    </div>
  );
}

/** SafeHer Kids — an educational area, not a reporting tool. Never asks a child to disclose anything. */
export default function Kids() {
  const { t, lang } = useI18n();
  const { content: c, fallback } = kidsFor(lang);
  const [progress, setProgress] = useState<Progress>(load);
  const [game, setGame] = useState<GameId | null>(null);
  const [justFinished, setJustFinished] = useState(false);
  const age = progress.age;

  const update = (p: Progress) => { setProgress(p); save(p); };
  const finish = (g: GameId) => {
    update({ ...progress, done: progress.done.includes(g) ? progress.done : [...progress.done, g] });
    setJustFinished(true);
  };
  const open = (g: GameId | null) => { setGame(g); setJustFinished(false); window.scrollTo?.({ top: 0 }); };

  const questions = useMemo<Question[]>(() => {
    if (!age || !game || game === 'plan') return [];
    if (game === 'safeOrUnsafe') {
      return c.safeOrUnsafe.filter((s) => s.ages.includes(age)).map((s) => ({
        emoji: s.emoji, prompt: s.prompt, ages: s.ages,
        options: [
          { text: t('kids.safe'), good: s.answer === 'safe', feedback: s.explain },
          { text: t('kids.unsafe'), good: s.answer === 'unsafe', feedback: s.explain },
          { text: t('kids.unsure'), good: true, feedback: `${c.unsureFeedback} ${s.explain}` },
        ],
      }));
    }
    return c[game].filter((q) => q.ages.includes(age));
  }, [age, game, c, t]);

  const rewards = rewardsFor(progress.done);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <header className="mb-6 rounded-[2rem] bg-[radial-gradient(ellipse_at_top_left,var(--color-rose-100),var(--color-plum-50))] p-6 sm:p-8">
        <p className="text-4xl" aria-hidden>🌈 ⭐ 🛡️</p>
        <h1 className="mt-2 text-4xl font-semibold text-ink">{t('kids.title')}</h1>
        <p className="mt-1 text-xl font-semibold text-plum-700">{t('kids.tagline')}</p>
        <p className="mt-2 max-w-2xl text-lg leading-relaxed text-ink-soft">{t('kids.intro')}</p>
      </header>

      <div className="mb-6 space-y-3">
        {fallback && <Alert tone="info" title={t('learn.englishOnly')} />}
        <p className="flex items-start gap-2 rounded-2xl bg-ok-bg px-5 py-4 text-lg font-semibold text-ok">
          <HeartHandshake className="mt-1 size-5 shrink-0" aria-hidden /> {t('kids.tellAdult')}
        </p>
      </div>

      {!age ? (
        <section aria-labelledby="age-h" className="card p-6 text-center">
          <h2 id="age-h" className="text-2xl font-semibold">{t('kids.chooseAge')}</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {(['young', 'middle', 'teen'] as const).map((a) => (
              <button key={a} type="button" onClick={() => update({ ...progress, age: a })} className="h-20 rounded-2xl border-2 border-line bg-white text-3xl font-semibold hover:border-plum-300 hover:bg-plum-50">
                {t(`kids.ages.${a}`)}
              </button>
            ))}
          </div>
        </section>
      ) : game ? (
        <section aria-labelledby="game-h">
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => open(null)}>{t('kids.allGames')}</Button>
          <h2 id="game-h" className="mt-3 flex items-center gap-3 text-3xl font-semibold"><span aria-hidden>{GAME_EMOJI[game]}</span>{t(`kids.games.${game}`)}</h2>
          {game !== 'plan' && <p className="mt-2 text-lg text-ink-soft">{c.intros[game]}</p>}
          <div className="mt-5">
            {justFinished ? (
              <div className="card p-8 text-center" role="status">
                <p className="text-6xl" aria-hidden>⭐</p>
                <p className="mt-3 text-2xl font-semibold">{t('kids.wellDone')}</p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <Button size="lg" variant="soft" icon={<RotateCcw className="size-5" />} onClick={() => open(game)}>{t('kids.playAgain')}</Button>
                  <Button size="lg" onClick={() => open(null)}>{t('kids.allGames')}</Button>
                </div>
              </div>
            ) : game === 'plan' ? (
              <PlanBuilder onFinish={() => finish('plan')} />
            ) : (
              <ChoiceGame key={`${game}-${age}`} questions={questions} onFinish={() => finish(game)} />
            )}
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-lg font-semibold">{t('kids.chooseAge')} <span className="text-plum-700">{t(`kids.ages.${age}`)}</span></p>
            <Button size="sm" variant="ghost" onClick={() => update({ ...progress, age: null })}>{t('kids.changeAge')}</Button>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {GAME_IDS.map((g) => (
              <li key={g}>
                <button type="button" onClick={() => open(g)} className="flex h-full w-full flex-col items-start gap-2 rounded-3xl border-2 border-line bg-white p-5 text-left transition-shadow hover:border-plum-300 hover:shadow-[var(--shadow-lift)]">
                  <span className="text-4xl" aria-hidden>{GAME_EMOJI[g]}</span>
                  <span className="text-lg font-semibold">{t(`kids.games.${g}`)}</span>
                  {progress.done.includes(g) && <span className="inline-flex items-center gap-1 text-sm font-semibold text-ok"><Star className="size-4 fill-current" aria-hidden />{t('kids.rewards.star')}</span>}
                </button>
              </li>
            ))}
          </ul>

          <section aria-labelledby="rewards-h" className="card mt-8 p-6">
            <h2 id="rewards-h" className="text-2xl font-semibold">{t('kids.rewardsTitle')}</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-4">
              {(['star', 'learner', 'kindness', 'champion'] as const).map((r) => (
                <li key={r} className={cx('rounded-2xl p-4 text-center', rewards[r] ? 'bg-rose-50' : 'bg-linen opacity-50')}>
                  <span className="text-3xl" aria-hidden>{{ star: '⭐', learner: '🧠', kindness: '💖', champion: '🏆' }[r]}</span>
                  <p className="mt-1 font-semibold">{t(`kids.rewards.${r}`)}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-ink-faint">{t('kids.rewardsNote')}</p>
            {progress.done.length > 0 && (
              <Button size="sm" variant="ghost" className="mt-2" icon={<Trash2 className="size-4" />} onClick={() => update({ ...progress, done: [] })}>{t('kids.resetRewards')}</Button>
            )}
          </section>
        </>
      )}

      <p className="mt-8 text-center text-lg font-semibold text-rose-700">{t('kids.neverFault')}</p>

      <details className="card mt-10 p-6">
        <summary className="cursor-pointer text-xl font-semibold">{t('kids.parentTitle')}</summary>
        <p className="mt-2 text-ink-soft">{t('kids.parentIntro')}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {c.parent.map((s) => (
            <div key={s.title} className="rounded-2xl bg-linen p-5">
              <h3 className="font-sans text-lg font-semibold tracking-normal">{s.title}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed text-ink-soft">
                {s.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </details>
      <p className="mt-4 text-center text-xs text-ink-faint">{t('kids.reviewNote')}</p>
    </div>
  );
}
