import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Copy, Lock, Save, Search, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { publicReportService } from '../../services';
import { toApiError } from '../../services/api';
import { Alert, Button, Card, Checkbox, Input, Modal, PageHeader, RadioCard, Select, Textarea } from '../../components/ui';
import { ReadAloud } from '../../components/brand';
import { ReportBadge } from '../../components/status';
import { REPORT_CATEGORIES, type ReportCategory, type ReportStatus } from '../../types';
import { useReportDraft } from '../../hooks/useReportDraft';
import { ReportDraftPanel } from '../../components/ReportDraftPanel';
import { isLocked } from '../../utils/reportDrafts';

/** What a public draft holds (no consent flag: consent is always given again at submit time). */
type PublicDraft = { category?: ReportCategory; description?: string; incidentPeriod?: string; region?: string };
const cleanPublic = (v: PublicDraft) => ({
  category: v.category,
  description: v.description?.trim() || undefined,
  incidentPeriod: v.incidentPeriod || undefined,
  region: v.region?.trim() || undefined,
  anonymous: true,
  consent: true,
});

function Secret({ label, value }: { label: string; value: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-line bg-linen p-4 text-left">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{label}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="break-all font-mono text-lg font-semibold">{value}</span>
        <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true))}>
          {copied ? t('common.copied') : t('common.copy')}
        </Button>
      </div>
    </div>
  );
}

/** Anonymous report without an account. Always anonymous; nothing identifying is requested. */
export function PublicReport() {
  const { t, formatDate } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [resumed, setResumed] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [removed, setRemoved] = useState<{ referenceCode: string; accessKey: string } | null>(null);
  const draft = useReportDraft<PublicDraft, { referenceCode: string; accessKey: string }>('public', (f, key) => publicReportService.create(cleanPublic(f), key));
  const done = removed ?? (draft.state?.status === 'submitted' ? draft.state.result : null);
  const schema = z.object({
    category: z.enum(REPORT_CATEGORIES as [ReportCategory, ...ReportCategory[]], { message: t('validation.required') }),
    description: z.string().max(5000, t('validation.tooLong')).optional(),
    incidentPeriod: z.string().optional(),
    region: z.string().max(60).optional(),
    consent: z.boolean().refine((v) => v, t('validation.consent')),
  });
  type F = z.infer<typeof schema>;
  const { register, handleSubmit, watch, setValue, getValues, reset, formState } = useForm<F>({ resolver: zodResolver(schema), defaultValues: { consent: false, description: '' } });
  const category = watch('category');

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      // The user's confirmation: queued with a duplicate-safe key, sent now if online, otherwise when back online.
      await draft.submit({ category: v.category, description: v.description, incidentPeriod: v.incidentPeriod, region: v.region });
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'NETWORK' ? t('common.offline') : err.message);
    }
  });

  if (done)
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card className="text-center">
          <CheckCircle2 className="mx-auto size-14 text-ok" />
          <h1 className="mt-3 text-3xl font-semibold">{t('newReport.successTitle')}</h1>
          <p className="mt-2 text-ink-soft">{t('newReport.successBody')}</p>
          <div className="mt-6 space-y-3">
            <Secret label={t('reports.reference')} value={done.referenceCode} />
            <Secret label={t('reports.accessKey')} value={done.accessKey} />
          </div>
          <Alert tone="warning" className="mt-4 text-left" title={t('newReport.keepSafe')} />
          {removed ? (
            <p className="mt-4 text-sm text-ok" role="status">{t('drafts.removed')}</p>
          ) : (
            <div className="mt-4 rounded-xl bg-linen p-4 text-left text-sm">
              <p>{t('drafts.keepCodeNow')}</p>
              <Button size="sm" variant="soft" className="mt-2" onClick={async () => { setRemoved(done); await draft.remove(); }}>{t('drafts.done')}</Button>
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link to="/report/track" className="inline-flex h-11 items-center rounded-xl bg-plum-700 px-5 font-semibold text-white">{t('nav.trackReport')}</Link>
            <Link to="/services" className="inline-flex h-11 items-center rounded-xl border border-line px-5 font-semibold">{t('nav.services')}</Link>
          </div>
        </Card>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <PageHeader title={t('publicReport.title')} intro={t('publicReport.intro')} actions={<ReadAloud text={`${t('publicReport.intro')} ${t('newReport.pressureNote')}`} />} />
      <Alert tone="info" className="mb-5" title={t('publicReport.noAccount')} />
      {error && <Alert tone="danger" className="mb-4" title={error} />}
      <ReportDraftPanel draft={draft} resumed={resumed} onResume={(f) => { reset({ ...f, description: f.description ?? '', consent: false }); setResumed(true); }} />
      {!isLocked(draft.state?.status) && (
      <form onSubmit={submit} noValidate>
        <Card className="space-y-6">
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">{t('newReport.categoryLabel')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {REPORT_CATEGORIES.map((c) => (
                <RadioCard key={c} name="category" value={c} checked={category === c} onChange={(v) => setValue('category', v as ReportCategory, { shouldValidate: true })} title={t(`reports.category.${c}`)} />
              ))}
            </div>
            {formState.errors.category && <p role="alert" className="mt-2 text-sm text-ember-600">{formState.errors.category.message}</p>}
          </fieldset>
          <Textarea label={t('newReport.descLabel')} hint={t('newReport.descHint')} optional maxLength={5000} {...register('description')} error={formState.errors.description?.message} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label={t('newReport.period')} optional {...register('incidentPeriod')}>
              <option value="">—</option>
              {['today', 'this_week', 'this_month', 'earlier', 'ongoing', 'prefer_not'].map((p) => <option key={p} value={p}>{t(`newReport.periods.${p}`)}</option>)}
            </Select>
            <Input label={t('newReport.region')} hint={t('newReport.regionHint')} optional {...register('region')} autoComplete="off" />
          </div>
          <div className="rounded-2xl bg-linen p-5">
            <h2 className="mb-3 flex items-center gap-2 font-sans text-base font-semibold tracking-normal"><Lock className="size-4 text-plum-600" />{t('newReport.consentTitle')}</h2>
            <ul className="space-y-2 text-sm leading-relaxed text-ink-soft">
              {['consent1', 'consent2', 'consent3', 'consent4'].map((k) => <li key={k} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-plum-600" />{t(`newReport.${k}`)}</li>)}
            </ul>
            <p className="mt-3 text-xs text-ink-faint">{t('digital.evidenceNote')}</p>
          </div>
          <Checkbox label={t('newReport.consentCheck')} {...register('consent')} error={formState.errors.consent?.message} />
          <p className="text-sm text-ink-faint">{t('newReport.pressureNote')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={formState.isSubmitting} icon={<Lock className="size-4" />}>{t('newReport.submit')}</Button>
            {draft.persistent && (
              <Button
                variant="outline"
                size="lg"
                icon={<Save className="size-4" />}
                onClick={async () => {
                  const { category: c, description, incidentPeriod, region } = getValues();
                  const d = await draft.save({ category: c, description, incidentPeriod, region });
                  setResumed(true);
                  setSavedAt(d?.updatedAt ?? Date.now());
                }}
              >
                {t('drafts.save')}
              </Button>
            )}
          </div>
          {savedAt && <p role="status" className="text-sm text-ok">{t('drafts.saved', { time: formatDate(new Date(savedAt), { timeStyle: 'short' }) })}</p>}
        </Card>
      </form>
      )}
    </div>
  );
}

export function TrackReport() {
  const { t, formatDate } = useI18n();
  const [ref, setRef] = useState('');
  const [key, setKey] = useState('');
  const [result, setResult] = useState<{ referenceCode: string; category: string; status: string; updatedAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const check = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await publicReportService.lookup(ref, key));
    } catch (e) {
      const err = toApiError(e);
      setError(err.status === 429 ? t('publicReport.locked') : err.code === 'NETWORK' ? t('common.offline') : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <PageHeader title={t('publicReport.trackTitle')} intro={t('publicReport.trackIntro')} />
      <Card>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); check(); }}>
          <Input label={t('reports.reference')} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="SH-XXXX-XXXX / 12345678" autoComplete="off" />
          <Input label={t('publicReport.keyOrPin')} value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" type="password" />
          <Button type="submit" block loading={busy} disabled={ref.length < 6 || key.length < 6} icon={<Search className="size-4" />}>{t('reports.check')}</Button>
        </form>
        {error && <Alert tone="danger" className="mt-4" title={error} />}
        {deleted && <Alert tone="success" className="mt-4" title={t('publicReport.withdrawn')} />}
        {result && (
          <div className="mt-5 space-y-3 rounded-xl bg-linen p-4">
            <p className="font-mono font-semibold">{result.referenceCode}</p>
            <p className="text-sm">{t(`reports.category.${result.category}`)}</p>
            <ReportBadge status={result.status as ReportStatus} />
            <p className="text-xs text-ink-faint">{t('common.updated')}: {formatDate(result.updatedAt)}</p>
            <Button variant="ghost" size="sm" className="text-ember-600" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>{t('publicReport.withdraw')}</Button>
          </div>
        )}
      </Card>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('publicReport.withdraw')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={async () => { await publicReportService.withdraw(ref, key); setConfirm(false); setResult(null); setDeleted(true); }}>{t('common.delete')}</Button>
          </>
        }
      >
        <p className="text-ink-soft">{t('publicReport.withdrawConfirm')}</p>
      </Modal>
    </div>
  );
}
