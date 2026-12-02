import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, ClipboardList, FlaskConical, Mic, Send, ShieldCheck, Sparkles, Undo2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { assistantService, referralService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync, useRealtime } from '../../hooks/misc';
import { useDictation } from '../../hooks/useSpeech';
import { ServiceDirectory } from '../../components/ServiceDirectory';
import { ReferralBadge } from '../../components/status';
import { Alert, Badge, Button, EmptyState, Modal, PageHeader, Spinner, cx } from '../../components/ui';
import { ReadAloud } from '../../components/brand';
import type { ChatTurn, Referral } from '../../types';

export function Services() {
  const { t } = useI18n();
  return (
    <div>
      <PageHeader title={t('services.title')} intro={t('services.intro')} />
      <ServiceDirectory canRefer />
    </div>
  );
}

export function Referrals() {
  const { t, formatDate } = useI18n();
  const { data, loading, reload } = useAsync(() => referralService.list());
  const [withdrawing, setWithdrawing] = useState<Referral | null>(null);
  useRealtime({ 'referral:update': (() => reload()) as never });
  return (
    <div>
      <PageHeader title={t('referral.listTitle')} intro={t('referral.intro')} actions={<Link to="/dashboard/services" className="inline-flex h-11 items-center rounded-xl bg-juniper-700 px-5 font-semibold text-white">{t('services.requestReferral')}</Link>} />
      {loading && !data && <Spinner />}
      {data?.length === 0 && <EmptyState icon={<ClipboardList />} title={t('referral.empty')} />}
      <ul className="space-y-4">
        {data?.map((r) => (
          <li key={r.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {r.organization.name}
                  {r.organization.isDemo && <Badge tone="saffron" icon={<FlaskConical className="size-3" />}>{t('common.demo')}</Badge>}
                </p>
                <p className="text-sm text-ink-faint">{t(`services.category.${r.serviceCategory}`)} · {formatDate(r.createdAt)}</p>
              </div>
              <ReferralBadge status={r.status} />
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
              <Badge tone={r.shared.displayName ? 'juniper' : 'neutral'}>{t('referral.field.displayName')}: {r.shared.displayName ? t('common.yes') : t('common.no')}</Badge>
              <Badge tone={r.shared.phone ? 'juniper' : 'neutral'}>{t('referral.field.phone')}: {r.shared.phone ? t('common.yes') : t('common.no')}</Badge>
              <Badge tone={r.shared.reportReference ? 'juniper' : 'neutral'}>{t('referral.field.report')}: {r.shared.reportReference ?? t('common.no')}</Badge>
            </div>
            <ol className="mt-4 space-y-2 border-l-2 border-juniper-100 pl-4">
              {r.updates.map((u, i) => (
                <li key={i} className="text-sm">
                  <span className="font-medium">{t(`referral.status.${u.status}`)}</span>
                  <span className="text-ink-faint"> · {formatDate(u.createdAt)}</span>
                  {u.note && <p className="mt-0.5 rounded-lg bg-linen px-3 py-2 text-ink-soft">{u.note}</p>}
                </li>
              ))}
            </ol>
            {!['COMPLETED', 'DECLINED', 'WITHDRAWN'].includes(r.status) && (
              <div className="mt-4 flex justify-end">
                <Button size="sm" variant="ghost" icon={<Undo2 className="size-4" />} onClick={() => setWithdrawing(r)}>{t('referral.withdraw')}</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Modal
        open={!!withdrawing}
        onClose={() => setWithdrawing(null)}
        title={t('referral.withdraw')}
        footer={<><Button variant="ghost" onClick={() => setWithdrawing(null)}>{t('common.cancel')}</Button><Button variant="danger" onClick={async () => { await referralService.withdraw(withdrawing!.id); setWithdrawing(null); reload(); }}>{t('referral.withdraw')}</Button></>}
      >
        <p className="text-ink-soft">{t('referral.withdrawConfirm')}</p>
      </Modal>
    </div>
  );
}

export function Assistant() {
  const { t, lang, speechLang } = useI18n();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const info = useAsync(() => assistantService.info());
  const end = useRef<HTMLDivElement>(null);
  const dict = useDictation(speechLang, (text) => setInput((v) => (v ? `${v} ${text}` : text)));

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  const ask = async (text: string) => {
    if (!text.trim() || busy) return;
    const next: ChatTurn[] = [...turns, { role: 'user', content: text.trim() }];
    setTurns(next);
    setInput('');
    setBusy(true);
    setError(null);
    try {
      const r = await assistantService.chat(next.slice(-10), lang);
      setTurns([...next, { role: 'assistant', content: r.reply, suggestions: r.suggestions, source: r.source, fallback: r.fallback, crisis: r.crisis }]);
    } catch (e) {
      setError(toApiError(e).code === 'NETWORK' ? t('common.offline') : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <PageHeader title={t('assistant.title')} intro={t('assistant.intro')} actions={info.data && <Badge tone={info.data.provider === 'anthropic' ? 'info' : 'juniper'} icon={info.data.provider === 'anthropic' ? <Sparkles className="size-3" /> : <ShieldCheck className="size-3" />}>{info.data.provider === 'anthropic' ? 'AI + reviewed content' : t('assistant.sourceCurated')}</Badge>} />
      <Alert tone="neutral" className="mb-4" title={t('assistant.limits')} />
      <div className="card flex min-h-[26rem] flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          <div className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-juniper-700 text-white"><Bot className="size-5" /></span>
            <div className="rounded-2xl rounded-tl-sm bg-linen px-4 py-3">{t('assistant.welcome')}</div>
          </div>
          {turns.length === 0 && (
            <div className="pl-12">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">{t('assistant.suggestions')}</p>
              <div className="flex flex-wrap gap-2">
                {['q1', 'q2', 'q3', 'q4'].map((q) => (
                  <button key={q} onClick={() => ask(t(`assistant.${q}`))} className="rounded-full border border-line bg-white px-3.5 py-2 text-sm font-medium hover:border-juniper-300 hover:bg-juniper-50">
                    {t(`assistant.${q}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {turns.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-juniper-700 px-4 py-3 text-white">{m.content}</div>
              </div>
            ) : (
              <div key={i} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-juniper-700 text-white"><Bot className="size-5" /></span>
                <div className="max-w-[85%] space-y-2">
                  <div className={cx('whitespace-pre-line rounded-2xl rounded-tl-sm px-4 py-3 leading-relaxed', m.crisis ? 'border border-ember-100 bg-ember-50' : 'bg-linen')}>{m.content}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={m.source === 'ai' ? 'info' : 'juniper'}>{m.source === 'ai' ? t('assistant.sourceAi') : t('assistant.sourceCurated')}</Badge>
                    {m.fallback && <span className="text-xs text-ink-faint">{t('assistant.fallback')}</span>}
                    <ReadAloud text={m.content} />
                  </div>
                  {m.suggestions && m.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {m.suggestions.map((s) => (
                        <Link key={s.to} to={s.to} className={cx('rounded-full px-3.5 py-1.5 text-sm font-semibold', s.to.includes('emergency') ? 'bg-ember-600 text-white' : 'bg-juniper-50 text-juniper-800 hover:bg-juniper-100')}>
                          {t(s.labelKey)} →
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}
          {busy && <Spinner />}
          <div ref={end} />
        </div>
        {error && <Alert tone="danger" className="mx-5 mb-3" title={error} />}
        <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
          <label htmlFor="chat" className="sr-only">{t('assistant.placeholder')}</label>
          <input id="chat" value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} placeholder={t('assistant.placeholder')} className="h-12 min-w-0 flex-1 rounded-xl border border-line px-4 focus:border-juniper-500 focus:outline-none focus:ring-4 focus:ring-juniper-100" autoComplete="off" />
          {dict.supported && (
            <Button variant={dict.listening ? 'danger' : 'outline'} className="h-12 w-12 px-0" aria-label={dict.listening ? t('assistant.listening') : t('assistant.speak')} onClick={dict.listening ? dict.stop : dict.start}>
              <Mic className={cx('size-5', dict.listening && 'pulse-dot')} />
            </Button>
          )}
          <Button type="submit" className="h-12" loading={busy} icon={<Send className="size-4" />}>
            <span className="hidden sm:inline">{t('assistant.send')}</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
