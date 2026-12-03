import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Clock, FileText, Inbox, Lock, Phone, PlayCircle, Users, XCircle } from 'lucide-react';
import { LANGUAGES, useI18n } from '../../i18n';
import { orgPortalService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync, useRealtime } from '../../hooks/misc';
import { ReferralBadge, VerificationBadge } from '../../components/status';
import { Alert, Badge, Button, Card, CardTitle, EmptyState, Input, Modal, PageHeader, Spinner, Stat, Textarea, Toggle, cx } from '../../components/ui';
import type { Organization, OrgReferral, ReferralStatus } from '../../types';

export function OrgDashboard() {
  const { t, formatDate } = useI18n();
  const profile = useAsync(() => orgPortalService.profile());
  const refs = useAsync(() => orgPortalService.referrals());
  useRealtime({ 'referral:new': (() => refs.reload()) as never, 'referral:update': (() => refs.reload()) as never });
  const count = (s: ReferralStatus[]) => refs.data?.filter((r) => s.includes(r.status)).length ?? 0;
  return (
    <div>
      <PageHeader eyebrow={profile.data?.name} title={t('org.overview')} intro={t('org.privacyNote')} />
      {profile.data?.isDemo && <Alert tone="warning" className="mb-5" title={t('org.demoNote')} />}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={t('org.newCount')} value={count(['SUBMITTED', 'PENDING'])} icon={<Inbox className="size-5" />} tone="rose" />
        <Stat label={t('org.activeCount')} value={count(['ACCEPTED', 'IN_PROGRESS'])} icon={<PlayCircle className="size-5" />} />
        <Stat label={t('org.completedCount')} value={count(['COMPLETED'])} icon={<CheckCircle2 className="size-5" />} tone="info" />
      </div>
      <Card>
        <CardTitle icon={<Clock className="size-4" />} action={<Link to="/organization/referrals" className="text-sm font-semibold text-plum-700 hover:underline">{t('org.inbox')}</Link>}>
          {t('org.recent')}
        </CardTitle>
        {refs.data?.length ? (
          <ul className="divide-y divide-line">
            {refs.data.slice(0, 6).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span>
                  <span className="font-mono font-semibold">{r.caseCode}</span>
                  <span className="text-ink-faint"> · {t(`services.category.${r.serviceCategory}`)} · {formatDate(r.createdAt)}</span>
                </span>
                <ReferralBadge status={r.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-faint">{t('org.noReferrals')}</p>
        )}
      </Card>
    </div>
  );
}

const ACTIONS: Partial<Record<ReferralStatus, { to: ReferralStatus; key: string; variant: 'primary' | 'outline' | 'danger'; icon: React.ReactNode }[]>> = {
  SUBMITTED: [
    { to: 'ACCEPTED', key: 'org.accept', variant: 'primary', icon: <CheckCircle2 className="size-4" /> },
    { to: 'DECLINED', key: 'org.decline', variant: 'outline', icon: <XCircle className="size-4" /> },
  ],
  PENDING: [
    { to: 'ACCEPTED', key: 'org.accept', variant: 'primary', icon: <CheckCircle2 className="size-4" /> },
    { to: 'DECLINED', key: 'org.decline', variant: 'outline', icon: <XCircle className="size-4" /> },
  ],
  ACCEPTED: [
    { to: 'IN_PROGRESS', key: 'org.startWork', variant: 'primary', icon: <PlayCircle className="size-4" /> },
    { to: 'COMPLETED', key: 'org.complete', variant: 'outline', icon: <CheckCircle2 className="size-4" /> },
  ],
  IN_PROGRESS: [{ to: 'COMPLETED', key: 'org.complete', variant: 'primary', icon: <CheckCircle2 className="size-4" /> }],
};

function CaseModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, formatDate } = useI18n();
  const [ref, setRef] = useState<OrgReferral | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    orgPortalService.referral(id).then(setRef).catch((e) => setError(toApiError(e).message));
  }, [id]);
  const act = async (status: ReferralStatus) => {
    setBusy(true);
    try {
      setRef(await orgPortalService.updateStatus(id, status, note || undefined));
      setNote('');
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={ref ? `${t('org.caseCode')} ${ref.caseCode}` : t('common.loading')}>
      {error && <Alert tone="danger" className="mb-4" title={error} />}
      {!ref ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <ReferralBadge status={ref.status} />
            <Badge tone="plum">{t(`services.category.${ref.serviceCategory}`)}</Badge>
            <Badge>{ref.preferredContact === 'PHONE' ? t('referral.viaPhone') : t('referral.viaPlatform')}</Badge>
          </div>
          <Alert tone="neutral" title={t('org.privacyNote')} />
          {ref.status === 'WITHDRAWN' || !ref.shared ? (
            <Alert tone="warning" title={t('org.withdrawn')} />
          ) : (
            <section>
              <h3 className="mb-2 flex items-center gap-2 font-sans text-sm font-semibold uppercase tracking-wide text-plum-700"><Lock className="size-4" />{t('org.sharedTitle')}</h3>
              <dl className="divide-y divide-line rounded-xl border border-line text-sm">
                {[
                  [t('referral.field.displayName'), ref.shared.displayName],
                  [t('referral.field.phone'), ref.shared.phone],
                  [t('referral.field.message'), ref.shared.message],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 px-4 py-3">
                    <dt className="text-ink-faint">{k}</dt>
                    <dd className={cx('whitespace-pre-line break-words', !v && 'italic text-ink-faint')}>
                      {v ?? t('org.notShared')}
                      {k === t('referral.field.phone') && v && (
                        <a href={`tel:${v}`} className="ml-2 inline-flex items-center gap-1 font-semibold text-plum-700"><Phone className="size-3.5" />{t('services.call')}</a>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              {ref.shared.report && (
                <div className="mt-4 rounded-xl border border-line p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold"><FileText className="size-4" />{t('referral.field.report')} {ref.shared.report.referenceCode}</p>
                  <p className="mt-1 text-sm text-ink-faint">{t(`reports.category.${ref.shared.report.category}`)}{ref.shared.report.region ? ` · ${ref.shared.report.region}` : ''}</p>
                  {ref.shared.report.description && <p className="mt-2 whitespace-pre-line text-sm">{ref.shared.report.description}</p>}
                </div>
              )}
            </section>
          )}
          {ref.updates && (
            <ol className="space-y-1.5 border-l-2 border-plum-100 pl-4 text-sm">
              {ref.updates.map((u, i) => (
                <li key={i}>
                  <span className="font-medium">{t(`referral.status.${u.status}`)}</span>
                  <span className="text-ink-faint"> · {formatDate(u.createdAt)}</span>
                  {u.note && <p className="text-ink-soft">{u.note}</p>}
                </li>
              ))}
            </ol>
          )}
          {ACTIONS[ref.status] && (
            <div className="space-y-3 border-t border-line pt-4">
              <Textarea label={t('org.note')} optional className="min-h-20" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {ACTIONS[ref.status]!.map((a) => (
                  <Button key={a.to} variant={a.variant} icon={a.icon} loading={busy} onClick={() => act(a.to)}>{t(a.key)}</Button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function OrgReferrals() {
  const { t, formatDate } = useI18n();
  const [filter, setFilter] = useState<string>('');
  const { data, loading, reload } = useAsync(() => orgPortalService.referrals(filter || undefined), [filter]);
  const [open, setOpen] = useState<string | null>(null);
  useRealtime({ 'referral:new': (() => reload()) as never, 'referral:update': (() => reload()) as never });
  return (
    <div>
      <PageHeader title={t('org.inbox')} intro={t('org.privacyNote')} />
      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'SUBMITTED', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED', 'WITHDRAWN'].map((s) => (
          <button key={s || 'all'} aria-pressed={filter === s} onClick={() => setFilter(s)} className={cx('h-9 rounded-full border px-3.5 text-sm font-medium', filter === s ? 'border-plum-700 bg-plum-700 text-white' : 'border-line bg-white text-ink-soft')}>
            {s ? t(`referral.status.${s}`) : t('common.all')}
          </button>
        ))}
      </div>
      {loading && !data && <Spinner />}
      {data?.length === 0 && <EmptyState icon={<Inbox />} title={t('org.noReferrals')} />}
      {!!data?.length && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="bg-linen text-left text-ink-faint">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('org.caseCode')}</th>
                <th className="px-4 py-3 font-semibold">{t('referral.field.serviceCategory')}</th>
                <th className="px-4 py-3 font-semibold">{t('org.received')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.status')}</th>
                <th className="px-4 py-3"><span className="sr-only">{t('common.actions')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{r.caseCode}</td>
                  <td className="px-4 py-3">{t(`services.category.${r.serviceCategory}`)}</td>
                  <td className="px-4 py-3 text-ink-soft">{formatDate(r.createdAt)}</td>
                  <td className="px-4 py-3"><ReferralBadge status={r.status} /></td>
                  <td className="px-4 py-3 text-right"><Button size="sm" variant="soft" onClick={() => setOpen(r.id)}>{t('org.openCase')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <CaseModal id={open} onClose={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

export function OrgProfile() {
  const { t } = useI18n();
  const { data, setData } = useAsync(() => orgPortalService.profile());
  const staff = useAsync(() => orgPortalService.staff());
  const [form, setForm] = useState<Partial<Organization>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  useEffect(() => {
    if (data) setForm({ description: data.description, address: data.address, phone: data.phone, email: data.email, website: data.website, operatingHours: data.operatingHours, languages: data.languages, acceptsReferrals: data.acceptsReferrals, addressPublic: data.addressPublic, accessibilityInfo: data.accessibilityInfo });
  }, [data]);
  if (!data) return <Spinner />;
  const set = (p: Partial<Organization>) => setForm((f) => ({ ...f, ...p }));
  const langs = form.languages ?? [];
  return (
    <div className="max-w-3xl">
      <PageHeader title={t('org.profile')} eyebrow={data.name} />
      {msg && <Alert tone={msg.tone} className="mb-5" title={msg.text} />}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid size-10 place-items-center rounded-xl bg-plum-50 text-plum-700"><Building2 className="size-5" /></span>
          <span className="font-semibold">{data.name}</span>
          <VerificationBadge org={data} />
          <Badge tone="plum">{t(`services.category.${data.category}`)}</Badge>
        </div>
        <Textarea label={t('org.description')} value={form.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('services.hours')} value={form.operatingHours ?? ''} onChange={(e) => set({ operatingHours: e.target.value })} />
          <Input label={t('services.phone')} value={form.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} />
          <Input label={t('services.email')} type="email" value={form.email ?? ''} onChange={(e) => set({ email: e.target.value })} />
          <Input label={t('services.website')} type="url" placeholder="https://" value={form.website ?? ''} onChange={(e) => set({ website: e.target.value })} />
        </div>
        <Input label={t('services.address')} value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })} />
        <Toggle label={t('org2.addressPublic')} hint={t('org2.addressPublicHint')} checked={form.addressPublic ?? true} onChange={(v) => set({ addressPublic: v })} />
        <Input label={t('org2.accessibility')} optional value={form.accessibilityInfo ?? ''} onChange={(e) => set({ accessibilityInfo: e.target.value })} />
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t('services.languages')}</legend>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((l) => {
              const on = langs.includes(l.code);
              return (
                <button key={l.code} type="button" aria-pressed={on} onClick={() => set({ languages: on ? langs.filter((x) => x !== l.code) : [...langs, l.code] })} className={cx('h-10 rounded-full border px-4 text-sm font-medium', on ? 'border-plum-700 bg-plum-700 text-white' : 'border-line bg-white')}>
                  {l.native}
                </button>
              );
            })}
          </div>
        </fieldset>
        <Toggle label={t('org.acceptsReferrals')} checked={!!form.acceptsReferrals} onChange={(v) => set({ acceptsReferrals: v })} />
        <Button
          onClick={async () => {
            try {
              setData(await orgPortalService.updateProfile(form));
              setMsg({ tone: 'success', text: t('common.saved') });
            } catch (e) {
              setMsg({ tone: 'danger', text: toApiError(e).message });
            }
          }}
        >
          {t('org.save')}
        </Button>
      </Card>
      <Card className="mt-6">
        <CardTitle icon={<Users className="size-4" />}>{t('org2.staffTitle')}</CardTitle>
        <p className="mb-3 text-sm text-ink-faint">{t('org2.staffNote')}</p>
        <ul className="divide-y divide-line text-sm">
          {staff.data?.map((u) => (
            <li key={u.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span><span className="font-medium">{u.displayName}</span> <span className="text-ink-faint">· {u.email}</span></span>
              <Badge tone={u.isActive ? 'ok' : 'neutral'}>{u.isActive ? t('contacts.active') : t('contacts.inactive')}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
