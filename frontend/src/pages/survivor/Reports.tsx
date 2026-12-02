import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Copy, EyeOff, FileLock2, FilePlus2, Link2, Lock, Search, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { reportService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync } from '../../hooks/misc';
import { ReportBadge } from '../../components/status';
import { Alert, Badge, Button, Card, CardTitle, Checkbox, EmptyState, Input, Modal, PageHeader, RadioCard, Select, Spinner, Textarea, cx } from '../../components/ui';
import { ReadAloud } from '../../components/brand';
import { REPORT_CATEGORIES, type Report, type ReportCategory } from '../../types';

export function Reports() {
  const { t, formatDate } = useI18n();
  const { data, loading, reload } = useAsync(() => reportService.list());
  const [ref, setRef] = useState('');
  const [key, setKey] = useState('');
  const [lookup, setLookup] = useState<{ status: string; referenceCode: string } | null>(null);
  const [lookupErr, setLookupErr] = useState<string | null>(null);
  const [del, setDel] = useState<Report | null>(null);

  return (
    <div>
      <PageHeader title={t('reports.title')} intro={t('reports.intro')} actions={<Link to="/dashboard/reports/new" className="inline-flex h-11 items-center gap-2 rounded-xl bg-juniper-700 px-5 font-semibold text-white hover:bg-juniper-800"><FilePlus2 className="size-4" />{t('reports.new')}</Link>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div>
          {loading && !data && <Spinner />}
          {data?.length === 0 && <EmptyState icon={<FileLock2 />} title={t('reports.empty')}>{t('newReport.pressureNote')}</EmptyState>}
          <ul className="space-y-3">
            {data?.map((r) => (
              <li key={r.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{t(`reports.category.${r.category}`)}</p>
                    <p className="text-sm text-ink-faint">{t('reports.reference')}: <span className="font-mono">{r.referenceCode}</span> · {formatDate(r.createdAt, { dateStyle: 'medium' })}</p>
                  </div>
                  <ReportBadge status={r.status} />
                </div>
                {r.description && <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm text-ink-soft">{r.description}</p>}
                <div className="mt-3 flex justify-end">
                  <Button size="sm" variant="ghost" className="text-ember-600" icon={<Trash2 className="size-4" />} onClick={() => setDel(r)}>{t('common.delete')}</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <Card>
          <CardTitle icon={<Search className="size-4" />}>{t('reports.anonymousCheck')}</CardTitle>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setLookupErr(null);
              setLookup(null);
              try {
                setLookup(await reportService.lookup(ref, key));
              } catch (err) {
                setLookupErr(toApiError(err).message);
              }
            }}
          >
            <Input label={t('reports.reference')} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="SH-XXXX-XXXX" autoComplete="off" />
            <Input label={t('reports.accessKey')} value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
            <Button type="submit" variant="soft" block>{t('reports.check')}</Button>
            {lookup && <Alert tone="success" title={`${lookup.referenceCode}: ${t(`reports.status.${lookup.status}`)}`} />}
            {lookupErr && <Alert tone="danger" title={lookupErr} />}
          </form>
        </Card>
      </div>
      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title={t('reports.deleteConfirm')}
        footer={<><Button variant="ghost" onClick={() => setDel(null)}>{t('common.cancel')}</Button><Button variant="danger" onClick={async () => { await reportService.remove(del!.id); setDel(null); reload(); }}>{t('common.delete')}</Button></>}
      >
        <p className="font-mono">{del?.referenceCode}</p>
      </Modal>
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-line bg-linen p-4">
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

export function NewReport() {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof reportService.create>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({
    category: z.enum(REPORT_CATEGORIES as [ReportCategory, ...ReportCategory[]], { message: t('validation.required') }),
    description: z.string().max(5000, t('validation.tooLong')).optional(),
    incidentPeriod: z.string().optional(),
    region: z.string().max(60).optional(),
    anonymous: z.boolean(),
    wantsFollowUp: z.boolean(),
    consent: z.boolean().refine((v) => v, t('validation.consent')),
  });
  type F = z.infer<typeof schema>;
  const { register, handleSubmit, watch, setValue, trigger: validateField, formState } = useForm<F>({
    resolver: zodResolver(schema),
    defaultValues: { anonymous: false, wantsFollowUp: false, consent: false, description: '' },
  });
  const anonymous = watch('anonymous');
  const category = watch('category');

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      setResult(
        await reportService.create({
          ...v,
          description: v.description?.trim() || undefined,
          incidentPeriod: v.incidentPeriod || undefined,
          region: v.region?.trim() || undefined,
        }),
      );
    } catch (e) {
      setError(toApiError(e).message);
    }
  });

  if (result)
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="text-center">
          <CheckCircle2 className="mx-auto size-14 text-ok" />
          <h1 className="mt-3 text-3xl font-semibold">{t('newReport.successTitle')}</h1>
          <p className="mt-2 text-ink-soft">{t('newReport.successBody')}</p>
          <div className="mt-6 space-y-3 text-left">
            <CopyField label={t('reports.reference')} value={result.referenceCode} />
            {result.accessKey && (
              <>
                <CopyField label={t('reports.accessKey')} value={result.accessKey} />
                <Alert tone="warning" title={t('newReport.keepSafe')} />
              </>
            )}
          </div>
          <p className="mt-6 text-sm text-ink-soft">{t('newReport.nextSteps')}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link to="/dashboard/services" className="inline-flex h-11 items-center rounded-xl bg-juniper-700 px-5 font-semibold text-white">{t('nav.services')}</Link>
            <Link to="/dashboard/reports" className="inline-flex h-11 items-center rounded-xl border border-line px-5 font-semibold">{t('nav.reports')}</Link>
          </div>
        </Card>
      </div>
    );

  const steps = [t('newReport.step1'), t('newReport.step2'), t('newReport.step3')];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('newReport.title')} intro={t('newReport.intro')} actions={<ReadAloud text={`${t('newReport.intro')} ${t('newReport.pressureNote')}`} />} />
      <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined} className={cx('rounded-xl border px-3 py-2.5 text-sm font-semibold', i === step ? 'border-juniper-500 bg-juniper-50 text-juniper-800' : i < step ? 'border-line bg-white text-ok' : 'border-line bg-white text-ink-faint')}>
            <span className="mr-1.5">{i + 1}.</span>
            {s}
          </li>
        ))}
      </ol>
      <p className="mb-4 text-sm text-ink-faint">{t('newReport.pressureNote')}</p>
      {error && <Alert tone="danger" className="mb-4" title={error} />}
      <form onSubmit={submit} noValidate>
        <Card className="space-y-6">
          {step === 0 && (
            <>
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
                <Input label={t('newReport.region')} hint={t('newReport.regionHint')} optional {...register('region')} />
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <fieldset className="space-y-2">
                <legend className="mb-3 text-sm font-semibold">{t('newReport.identity')}</legend>
                <RadioCard name="identity" value="linked" checked={!anonymous} onChange={() => setValue('anonymous', false)} icon={<Link2 className="size-5" />} title={t('newReport.linked')} hint={t('newReport.linkedHint')} />
                <RadioCard name="identity" value="anon" checked={anonymous} onChange={() => { setValue('anonymous', true); setValue('wantsFollowUp', false); }} icon={<EyeOff className="size-5" />} title={t('newReport.anonymous')} hint={t('newReport.anonymousHint')} />
              </fieldset>
              {!anonymous && <Checkbox label={t('newReport.followUp')} {...register('wantsFollowUp')} />}
            </>
          )}
          {step === 2 && (
            <>
              <div className="rounded-2xl bg-linen p-5">
                <h2 className="mb-3 flex items-center gap-2 font-sans text-base font-semibold tracking-normal"><Lock className="size-4 text-juniper-600" />{t('newReport.consentTitle')}</h2>
                <ul className="space-y-2.5 text-sm leading-relaxed text-ink-soft">
                  {['consent1', 'consent2', 'consent3', 'consent4'].map((k) => (
                    <li key={k} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-juniper-600" />{t(`newReport.${k}`)}</li>
                  ))}
                </ul>
                <ReadAloud className="-ml-2 mt-2" text={['consent1', 'consent2', 'consent3', 'consent4'].map((k) => t(`newReport.${k}`)).join(' ')} />
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                {category && <Badge tone="juniper">{t(`reports.category.${category}`)}</Badge>}
                <Badge tone={anonymous ? 'saffron' : 'neutral'}>{anonymous ? t('newReport.anonymous') : t('newReport.linked')}</Badge>
              </div>
              <Checkbox label={t('newReport.consentCheck')} {...register('consent')} error={formState.errors.consent?.message} />
            </>
          )}
          <div className="flex justify-between gap-2 border-t border-line pt-5">
            {step > 0 ? <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>{t('common.back')}</Button> : <Link to="/dashboard/reports" className="inline-flex h-11 items-center rounded-xl px-4 font-semibold text-ink-soft hover:bg-sand">{t('common.cancel')}</Link>}
            {step < 2 ? (
              <Button onClick={async () => { if (step === 0 && !(await validateField(['category', 'description']))) return; setStep((s) => s + 1); }}>{t('common.next')}</Button>
            ) : (
              <Button type="submit" loading={formState.isSubmitting} icon={<Lock className="size-4" />}>{t('newReport.submit')}</Button>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}
