import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BadgeCheck, CheckCircle2, Clock, FlaskConical, Hand, LifeBuoy, MapPin, Navigation, Power, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { LANGUAGES, useI18n } from '../../i18n';
import { orgService, responderService } from '../../services';
import { toApiError } from '../../services/api';
import { getLocationOnce, useAsync, useRealtime } from '../../hooks/misc';
import { Alert, Badge, Button, Card, CardTitle, Checkbox, EmptyState, Input, PageHeader, RadioCard, Select, Spinner, Textarea, cx } from '../../components/ui';
import type { AssignmentDetail, ResponderAssignment } from '../../types';

/** Public application. Creates an UNTRUSTED applicant account — no access to anyone's data. */
export function ResponderApply() {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const orgs = useAsync(() => orgService.list({}));
  const schema = z.object({
    displayName: z.string().trim().min(1, t('validation.required')),
    email: z.string().email(t('validation.email')),
    password: z.string().min(10, t('validation.password')).refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), t('validation.password')),
    type: z.enum(['VOLUNTEER', 'SUPPORT_WORKER']),
    organizationId: z.string().optional(),
    qualifications: z.string().trim().min(20, t('validation.required')).max(2000, t('validation.tooLong')),
    trainingStatus: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']),
    serviceAreas: z.string().trim().min(2, t('validation.required')),
    languages: z.array(z.string()).min(1, t('validation.required')),
    availabilityNotes: z.string().max(255).optional(),
    agreeConfidentiality: z.boolean().refine((v) => v, t('validation.consent')),
    agreeBoundaries: z.boolean().refine((v) => v, t('validation.consent')),
  });
  type F = z.infer<typeof schema>;
  const { register, handleSubmit, watch, setValue, formState } = useForm<F>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'VOLUNTEER', trainingStatus: 'COMPLETED', languages: [], agreeConfidentiality: false, agreeBoundaries: false },
  });
  const type = watch('type');
  const langs = watch('languages') ?? [];

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      await responderService.apply({
        ...v,
        organizationId: v.organizationId || undefined,
        serviceAreas: v.serviceAreas.split(',').map((s) => s.trim()).filter(Boolean),
        availabilityNotes: v.availabilityNotes?.trim() || undefined,
      });
      setDone(true);
    } catch (e) {
      setError(toApiError(e).message);
    }
  });

  if (done)
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto size-14 text-ok" />
        <h1 className="mt-3 text-3xl font-semibold">{t('responder.submitted')}</h1>
        <p className="mt-2 text-ink-soft">{t('responder.notTrusted')}</p>
        <Link to="/login" className="mt-6 inline-flex h-11 items-center rounded-xl bg-plum-700 px-5 font-semibold text-white">{t('nav.login')}</Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <PageHeader title={t('responder.applyTitle')} intro={t('responder.applyIntro')} />
      <Alert tone="info" className="mb-5" title={t('responder.notTrusted')} />
      {error && <Alert tone="danger" className="mb-4" title={error} />}
      <form onSubmit={submit} noValidate>
        <Card className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t('auth.displayName')} {...register('displayName')} error={formState.errors.displayName?.message} />
            <Input label={t('auth.email')} type="email" autoComplete="email" {...register('email')} error={formState.errors.email?.message} />
          </div>
          <Input label={t('auth.password')} hint={t('auth.passwordRule')} type="password" autoComplete="new-password" {...register('password')} error={formState.errors.password?.message} />
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{t('responder.type')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <RadioCard name="type" value="VOLUNTEER" checked={type === 'VOLUNTEER'} onChange={() => setValue('type', 'VOLUNTEER')} title={t('responder.volunteer')} />
              <RadioCard name="type" value="SUPPORT_WORKER" checked={type === 'SUPPORT_WORKER'} onChange={() => setValue('type', 'SUPPORT_WORKER')} title={t('responder.supportWorker')} />
            </div>
          </fieldset>
          <Select label={t('responder.organization')} optional {...register('organizationId')}>
            <option value="">{t('responder.noOrg')}</option>
            {orgs.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
          <Textarea label={t('responder.qualifications')} hint={t('responder.qualificationsHint')} maxLength={2000} {...register('qualifications')} error={formState.errors.qualifications?.message} />
          <Select label={t('responder.training')} {...register('trainingStatus')}>
            {(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'] as const).map((s) => <option key={s} value={s}>{t(`responder.trainingStatus.${s}`)}</option>)}
          </Select>
          <Input label={t('responder.serviceAreas')} hint={t('responder.serviceAreasHint')} placeholder="Addis Ababa, Bole" {...register('serviceAreas')} error={formState.errors.serviceAreas?.message} />
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{t('responder.languages')}</legend>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => {
                const on = langs.includes(l.code);
                return (
                  <button key={l.code} type="button" aria-pressed={on} onClick={() => setValue('languages', on ? langs.filter((x) => x !== l.code) : [...langs, l.code], { shouldValidate: true })} className={cx('h-10 rounded-full border px-4 text-sm font-medium', on ? 'border-plum-700 bg-plum-700 text-white' : 'border-line bg-white')}>
                    {l.native}
                  </button>
                );
              })}
            </div>
            {formState.errors.languages && <p className="mt-1 text-sm text-ember-600">{formState.errors.languages.message}</p>}
          </fieldset>
          <Input label={t('responder.availabilityNotes')} optional {...register('availabilityNotes')} />
          <div className="space-y-2 rounded-2xl bg-linen p-4">
            <Checkbox label={t('responder.agreeConfidentiality')} {...register('agreeConfidentiality')} error={formState.errors.agreeConfidentiality?.message} />
            <Checkbox label={t('responder.agreeBoundaries')} {...register('agreeBoundaries')} error={formState.errors.agreeBoundaries?.message} />
          </div>
          <Button type="submit" size="lg" loading={formState.isSubmitting}>{t('responder.submit')}</Button>
        </Card>
      </form>
    </div>
  );
}

const STATUS_TONE = { APPLIED: 'info', UNDER_REVIEW: 'warn', APPROVED: 'ok', REJECTED: 'danger', SUSPENDED: 'danger', REVOKED: 'danger' } as const;
const NEXT: Record<string, ('EN_ROUTE' | 'SUPPORTING' | 'COMPLETED' | 'CANCELLED')[]> = {
  ACCEPTED: ['EN_ROUTE', 'SUPPORTING', 'COMPLETED', 'CANCELLED'],
  EN_ROUTE: ['SUPPORTING', 'COMPLETED', 'CANCELLED'],
  SUPPORTING: ['COMPLETED', 'CANCELLED'],
};

function ActiveAssignment({ a, onChange }: { a: ResponderAssignment; onChange: () => void }) {
  const { t, formatDate } = useI18n();
  const [d, setD] = useState<AssignmentDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    responderService.assignment(a.id).then(setD).catch((e) => setErr(toApiError(e).message));
  }, [a.id]);
  useEffect(load, [load]);
  if (err) return <Alert tone="warning" title={err} />;
  if (!d) return <Spinner />;
  const lang = LANGUAGES.find((l) => l.code === d.language)?.native ?? d.language;
  return (
    <Card className="border-plum-200">
      <CardTitle icon={<LifeBuoy className="size-4" />} action={<Badge tone="plum">{t(`responder.assignment.${d.status}`)}</Badge>}>{t('responder.activeTitle')}</CardTitle>
      {d.isSimulated && <Alert tone="warning" className="mb-4" title={t('responder.demoNote')} />}
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-linen p-3"><dt className="text-xs text-ink-faint">{t('responder.alias')}</dt><dd className="font-semibold">{d.alias ?? t('track.someone')}</dd></div>
        <div className="rounded-xl bg-linen p-3"><dt className="text-xs text-ink-faint">{t('responder.offerLang', { lang: '' })}</dt><dd className="font-semibold">{lang}</dd></div>
        <div className="rounded-xl bg-linen p-3 sm:col-span-2">
          <dt className="text-xs text-ink-faint">{t('responder.location')}</dt>
          {d.location ? (
            <dd className="space-y-1">
              {d.location.area && <p className="font-semibold">{t('sos.manualArea', { area: d.location.area })}</p>}
              {d.location.coords && (
                <p className="font-mono text-sm">
                  {d.location.coords} {d.location.isApproximate ? `(${t('responder.approx')})` : ''}{' '}
                  <a className="ml-2 font-sans font-semibold text-plum-700 underline" target="_blank" rel="noreferrer noopener" href={`https://www.openstreetmap.org/?mlat=${d.location.coords.split(',')[0]}&mlon=${d.location.coords.split(',')[1]}#map=17/${d.location.coords.replace(',', '/')}`}>{t('responder.openMap')}</a>
                </p>
              )}
              <p className="text-xs text-ink-faint">{formatDate(d.location.capturedAt)}</p>
            </dd>
          ) : (
            <dd className="text-sm text-ink-soft">{t('responder.noLocation')}</dd>
          )}
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        {(NEXT[d.status] ?? []).map((s) => (
          <Button key={s} variant={s === 'CANCELLED' ? 'ghost' : s === 'COMPLETED' ? 'outline' : 'primary'} onClick={async () => { await responderService.setStatus(a.id, s); onChange(); load(); }}>
            {t(`responder.next.${s}`)}
          </Button>
        ))}
      </div>
    </Card>
  );
}

export function ResponderPortal() {
  const { t, formatDate, raw } = useI18n();
  const me = useAsync(() => responderService.me());
  const p = me.data;
  const verified = p?.status === 'APPROVED';
  const [assignments, setAssignments] = useState<ResponderAssignment[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [shareBase, setShareBase] = useState(true);
  const [hours, setHours] = useState(4);
  const [areas, setAreas] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAssignments = useCallback(() => {
    if (!verified) return;
    responderService.assignments().then(setAssignments).catch((e) => setErr(toApiError(e).message));
  }, [verified]);
  useEffect(loadAssignments, [loadAssignments]);
  useEffect(() => {
    if (p) setAreas(p.serviceAreas.join(', '));
  }, [p]);
  useRealtime({ 'responder:offer': (() => loadAssignments()) as never, 'responder:update': (() => loadAssignments()) as never });
  useEffect(() => {
    if (!verified) return;
    const id = setInterval(loadAssignments, 10_000);
    return () => clearInterval(id);
  }, [verified, loadAssignments]);

  const setAvailability = async (available: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      let coords: { lat?: number; lng?: number } = {};
      if (available && shareBase) {
        const g = await getLocationOnce(8000);
        if (g.ok) coords = { lat: g.location.lat, lng: g.location.lng };
      }
      me.setData(await responderService.availability({ available, hours, ...coords }));
    } catch (e) {
      setErr(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (me.loading && !p) return <Spinner />;
  if (!p) return <Alert tone="danger" title={me.error?.message ?? t('common.error')} />;

  const offers = assignments?.filter((a) => a.status === 'OFFERED') ?? [];
  const active = assignments?.filter((a) => ['ACCEPTED', 'EN_ROUTE', 'SUPPORTING'].includes(a.status)) ?? [];
  const past = assignments?.filter((a) => !['OFFERED', 'ACCEPTED', 'EN_ROUTE', 'SUPPORTING'].includes(a.status)) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('responder.portalTitle')} intro={t(`responder.statusHelp.${p.status}`)} actions={<Badge tone={STATUS_TONE[p.status]} icon={verified ? <BadgeCheck className="size-3.5" /> : undefined}>{t(`responder.status.${p.status}`)}</Badge>} />
      {err && <Alert tone="danger" title={err} />}
      {p.decisionReason && <Alert tone="warning" title={p.decisionReason} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<ShieldCheck className="size-4" />}>{t('adminResp.title')}</CardTitle>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">{p.identityVerified ? <CheckCircle2 className="size-4 text-ok" /> : <Clock className="size-4 text-warn" />}{p.identityVerified ? t('responder.identity') : t('adminResp.notVerified')}</li>
            <li className="flex items-center gap-2">{p.trainingStatus === 'COMPLETED' ? <CheckCircle2 className="size-4 text-ok" /> : <Clock className="size-4 text-warn" />}{t('responder.training')}: {t(`responder.trainingStatus.${p.trainingStatus}`)}{p.trainingCompletedAt ? ` · ${formatDate(p.trainingCompletedAt, { dateStyle: 'medium' })}` : ''}</li>
            {p.verificationExpiresAt && <li className="flex items-center gap-2"><BadgeCheck className="size-4 text-plum-600" />{t('responder.verificationExpires', { date: formatDate(p.verificationExpiresAt, { dateStyle: 'medium' }) })}</li>}
            {p.organization && <li>{p.organization.name} {p.organization.isDemo && <Badge tone="rose">{t('common.demo')}</Badge>}</li>}
          </ul>
          <div className="mt-5 space-y-3 border-t border-line pt-4">
            <Input label={t('responder.serviceAreas')} hint={t('responder.serviceAreasHint')} value={areas} onChange={(e) => setAreas(e.target.value)} />
            <Button variant="outline" size="sm" onClick={async () => { me.setData(await responderService.update({ serviceAreas: areas.split(',').map((s) => s.trim()).filter(Boolean) })); }}>{t('common.save')}</Button>
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Power className="size-4" />}>{t('responder.availability')}</CardTitle>
          {!verified ? (
            <Alert tone="neutral" title={t(`responder.statusHelp.${p.status}`)} />
          ) : (
            <div className="space-y-4">
              <div className={cx('flex items-center gap-2 rounded-xl px-4 py-3 font-semibold', p.isAvailable ? 'bg-ok-bg text-ok' : 'bg-sand text-ink-soft')} role="status">
                <span className={cx('size-2.5 rounded-full', p.isAvailable ? 'pulse-dot bg-ok' : 'bg-ink-faint')} />
                {p.isAvailable ? t('responder.available') : t('responder.offline')}
                {p.isAvailable && p.availableUntil && <span className="font-normal"> · {formatDate(p.availableUntil, { timeStyle: 'short' })}</span>}
              </div>
              {!p.isAvailable && (
                <>
                  <Select label={t('responder.availability')} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                    {[1, 2, 4, 8, 12].map((h) => <option key={h} value={h}>{t('responder.forHours', { n: h })}</option>)}
                  </Select>
                  <Checkbox label={t('responder.shareBase')} checked={shareBase} onChange={(e) => setShareBase(e.target.checked)} />
                </>
              )}
              <Button loading={busy} variant={p.isAvailable ? 'outline' : 'primary'} onClick={() => setAvailability(!p.isAvailable)}>
                {p.isAvailable ? t('responder.goOffline') : t('responder.goAvailable')}
              </Button>
            </div>
          )}
        </Card>
      </div>

      {verified && (
        <>
          {active.map((a) => <ActiveAssignment key={a.id} a={a} onChange={loadAssignments} />)}
          <Card>
            <CardTitle icon={<Hand className="size-4" />}>{t('responder.incoming')}</CardTitle>
            {!assignments ? <Spinner /> : offers.length === 0 ? (
              <EmptyState icon={<LifeBuoy />} title={t('responder.none')} />
            ) : (
              <ul className="space-y-3">
                {offers.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-plum-200 bg-plum-50/60 p-4">
                    <div>
                      <p className="font-semibold">{t('responder.offer')}</p>
                      <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-soft">
                        <span className="flex items-center gap-1"><MapPin className="size-3.5" />{o.distanceKm !== null ? t('responder.offerKm', { km: o.distanceKm }) : t('responder.offerArea')}</span>
                        <span>{t('responder.offerLang', { lang: LANGUAGES.find((l) => l.code === o.language)?.native ?? o.language })}</span>
                        {o.expiresAt && <span className="flex items-center gap-1"><Clock className="size-3.5" />{t('responder.expires', { time: formatDate(o.expiresAt, { timeStyle: 'short' }) })}</span>}
                      </p>
                      {o.isSimulated && <Badge tone="rose" icon={<FlaskConical className="size-3" />} className="mt-1">{t('common.simulated')}</Badge>}
                    </div>
                    <div className="flex gap-2">
                      <Button icon={<Navigation className="size-4" />} onClick={async () => { try { await responderService.respond(o.id, 'ACCEPT'); } catch (e) { setErr(toApiError(e).message); } loadAssignments(); }}>{t('responder.accept')}</Button>
                      <Button variant="ghost" icon={<XCircle className="size-4" />} onClick={async () => { await responderService.respond(o.id, 'DECLINE'); loadAssignments(); }}>{t('responder.decline')}</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <Card className="border-rose-100 bg-rose-50/40">
        <CardTitle icon={<ShieldAlert className="size-4" />}>{t('responder.rulesTitle')}</CardTitle>
        <ul className="space-y-2 text-sm leading-relaxed">
          {raw<string[]>('responder.rules').map((r) => <li key={r} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-rose-700" />{r}</li>)}
        </ul>
      </Card>

      {verified && past.length > 0 && (
        <Card>
          <CardTitle icon={<Clock className="size-4" />}>{t('responder.history')}</CardTitle>
          <ul className="divide-y divide-line text-sm">
            {past.map((a) => (
              <li key={a.id} className="flex justify-between py-2">
                <span>{formatDate(a.offeredAt)}</span>
                <Badge>{t(`responder.assignment.${a.status}`)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

