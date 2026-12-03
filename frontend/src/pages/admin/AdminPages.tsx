import { useState, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Building2, ClipboardList, Eye, FileLock2, FlaskConical, Plus, ShieldAlert, ShieldCheck, Siren, UserPlus, Users } from 'lucide-react';
import { LANGUAGES, useI18n } from '../../i18n';
import { adminService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync, useRealtime } from '../../hooks/misc';
import { EmergencyBadge, ReferralBadge, ReportBadge, VerificationBadge } from '../../components/status';
import { Alert, Badge, Button, Card, CardTitle, Checkbox, Input, Modal, PageHeader, Select, Spinner, Stat, Textarea, cx } from '../../components/ui';
import { SERVICE_CATEGORIES, type EmergencyStatus, type Organization, type ReferralStatus, type ReportStatus } from '../../types';

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? '' : String(v));

export function Table({ head, children, min = '44rem' }: { head: ReactNode[]; children: ReactNode; min?: string }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth: min }}>
        <thead className="bg-linen text-left text-ink-faint">
          <tr>{head.map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
export function Pager({ page, total, onPage, pageSize = 25 }: { page: number; total: number; onPage: (p: number) => void; pageSize?: number }) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-ink-faint">{total} · {page}/{pages}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t('common.back')}</Button>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>{t('common.next')}</Button>
      </div>
    </div>
  );
}

export const Td = ({ children, className }: { children: ReactNode; className?: string }) => <td className={cx('px-4 py-3 align-top', className)}>{children}</td>;

/** Single-series chart theme: one plum hue, recessive grid, tooltip on hover. */
const AXIS = { stroke: 'var(--color-ink-faint)', fontSize: 12, tickLine: false, axisLine: false } as const;
const TOOLTIP = { contentStyle: { borderRadius: 12, border: '1px solid var(--color-line)', boxShadow: 'var(--shadow-soft)', fontSize: 13 }, cursor: { fill: 'var(--color-plum-50)' } };

function HBar({ data, label }: { data: { name: string; count: number }[]; label: string }) {
  if (!data.length) return <p className="py-8 text-center text-sm text-ink-faint">—</p>;
  return (
    <div style={{ height: Math.max(160, data.length * 38) }} role="img" aria-label={label}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }} barCategoryGap={8}>
          <CartesianGrid horizontal={false} stroke="var(--color-line)" strokeDasharray="2 4" />
          <XAxis type="number" allowDecimals={false} {...AXIS} />
          <YAxis type="category" dataKey="name" width={150} {...AXIS} />
          <Tooltip {...TOOLTIP} formatter={(v) => [v as number, label]} />
          <Bar isAnimationActive={false} dataKey="count" fill="var(--color-plum-500)" radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AdminDashboard() {
  const { t, formatDate } = useI18n();
  const ov = useAsync(() => adminService.overview());
  const an = useAsync(() => adminService.analytics());
  useRealtime({ 'emergency:new': (() => ov.reload()) as never, 'emergency:update': (() => ov.reload()) as never });
  if (!ov.data || !an.data) return <Spinner />;
  const o = ov.data as {
    users: number; activeAlerts: number; pendingResponderApplications: number; pendingCallbacks: number; alertsLast30d: number; reportsLast30d: number; openReferrals: number;
    organizations: { verified: number; pending: number };
    notificationStatus: Record<string, number>;
    integrations: Record<string, { provider?: string; simulated?: boolean }> & { assistant: { provider: string }; simulatorEnabled: boolean };
  };
  const a = an.data as {
    alertsDaily: { date: string; alerts: number; resolved: number }[];
    reportsByCategory: { key: string; count: number }[];
    referralsByStatus: { key: string; count: number }[];
    reportsByRegion: { key: string; count: number | null; suppressed: boolean }[];
    minCellSize: number;
  };
  const daily = a.alertsDaily.map((d) => ({ ...d, label: formatDate(d.date, { month: 'short', day: 'numeric' }) }));
  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.overview')} intro={t('admin.privacyNote')} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t('admin.activeAlerts')} value={o.activeAlerts} icon={<Siren className="size-5" />} tone="ember" />
        <Stat label={t('admin.alerts30')} value={o.alertsLast30d} icon={<Activity className="size-5" />} />
        <Stat label={t('admin.reports30')} value={o.reportsLast30d} icon={<FileLock2 className="size-5" />} tone="info" />
        <Stat label={t('admin.openReferrals')} value={o.openReferrals} icon={<ClipboardList className="size-5" />} tone="rose" />
        <Stat label={t('admin.users')} value={o.users} icon={<Users className="size-5" />} />
        <Stat label={t('admin.verifiedOrgs')} value={o.organizations.verified} icon={<ShieldCheck className="size-5" />} />
        <Stat label={t('admin.pendingOrgs')} value={o.organizations.pending} icon={<Building2 className="size-5" />} tone="rose" hint={`${t('system.pendingResponders')}: ${o.pendingResponderApplications} · ${t('system.pendingCallbacks')}: ${o.pendingCallbacks}`} />
        <Card className="p-5">
          <p className="mb-2 text-sm text-ink-soft">{t('admin.integrations')}</p>
          <div className="flex flex-wrap gap-1.5">
            {(['SMS', 'PUSH', 'VOICE'] as const).map((k) => (
              <Badge key={k} tone={o.integrations[k]?.simulated ? 'rose' : 'ok'} icon={o.integrations[k]?.simulated ? <FlaskConical className="size-3" /> : undefined}>
                {k}: {o.integrations[k]?.simulated ? t('admin.simulated') : t('admin.live')}
              </Badge>
            ))}
            <Badge tone="plum">AI: {o.integrations.assistant.provider}</Badge>
          </div>
        </Card>
      </div>

      <Card>
        <CardTitle icon={<Activity className="size-4" />}>{t('admin.alertsChart')}</CardTitle>
        <div className="h-64" role="img" aria-label={t('admin.alertsChart')}>
          <ResponsiveContainer>
            <AreaChart data={daily} margin={{ left: -16, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-plum-500)" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="var(--color-plum-500)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="2 4" />
              <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={24} />
              <YAxis allowDecimals={false} {...AXIS} />
              <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--color-plum-300)' }} formatter={(v) => [v as number, t('admin.alertsChart')]} />
              <Area isAnimationActive={false} type="monotone" dataKey="alerts" stroke="var(--color-plum-600)" strokeWidth={2} fill="url(#g)" activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<FileLock2 className="size-4" />}>{t('admin.reportsByCategory')}</CardTitle>
          <HBar label={t('admin.reportsByCategory')} data={a.reportsByCategory.map((r) => ({ name: t(`reports.category.${r.key}`), count: r.count }))} />
        </Card>
        <Card>
          <CardTitle icon={<ClipboardList className="size-4" />}>{t('admin.referralsByStatus')}</CardTitle>
          <HBar label={t('admin.referralsByStatus')} data={a.referralsByStatus.map((r) => ({ name: t(`referral.status.${r.key}`), count: r.count }))} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<Building2 className="size-4" />}>{t('admin.byRegion')}</CardTitle>
          {a.reportsByRegion.length ? (
            <ul className="divide-y divide-line text-sm">
              {a.reportsByRegion.map((r) => (
                <li key={r.key} className="flex justify-between py-2">
                  <span>{r.key}</span>
                  <span className={r.suppressed ? 'text-ink-faint' : 'font-semibold'}>{r.suppressed ? t('admin.suppressed', { n: a.minCellSize }) : r.count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-faint">—</p>
          )}
        </Card>
        <Card>
          <CardTitle icon={<Siren className="size-4" />}>{t('admin.notifications')} (30d)</CardTitle>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {['QUEUED', 'ACCEPTED', 'SENT', 'DELIVERED', 'FAILED'].map((k) => (
              <li key={k} className="flex justify-between rounded-xl bg-linen px-3 py-2">
                <span>{t(`sos.attempt.${k}`)}</span>
                <span className="font-semibold">{o.notificationStatus[k] ?? 0}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

export function ReasonModal({ title, warn, onConfirm, onClose, confirmLabel, danger }: { title: string; warn?: string; onConfirm: (reason: string) => Promise<void>; onClose: () => void; confirmLabel: string; danger?: boolean }) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            disabled={reason.trim().length < 5}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(reason.trim());
                onClose();
              } catch (e) {
                setError(toApiError(e).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {warn && <Alert tone="warning" title={warn} />}
        {error && <Alert tone="danger" title={error} />}
        <Textarea label={t('admin.reasonPrompt')} className="min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} />
      </div>
    </Modal>
  );
}

export function AdminUsers() {
  const { t, formatDate } = useI18n();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const users = useAsync(() => adminService.users({ q: q || undefined, page }), [q, page]);
  const orgs = useAsync(() => adminService.orgs());
  const [toggle, setToggle] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ email: '', displayName: '', password: '', role: 'ORG_STAFF', organizationId: '' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title={t('nav.adminUsers')} actions={<Button icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)}>{t('admin.createStaff')}</Button>} />
      <div className="mb-4 max-w-sm">
        <Input label={t('common.search')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
      {!users.data ? <Spinner /> : (
        <>
        <Table head={[t('auth.email'), t('auth.displayName'), t('admin.role'), t('admin.organization'), t('admin.lastLogin'), '']}>
          {users.data.items.map((u) => (
            <tr key={s(u.id)}>
              <Td>{s(u.email)}</Td>
              <Td>{s(u.displayName)}</Td>
              <Td><Badge tone={u.role === 'ADMIN' ? 'danger' : u.role === 'ORG_STAFF' ? 'info' : u.role === 'SURVIVOR' ? 'plum' : 'ok'}>{s(u.role)}</Badge></Td>
              <Td>{s(u.organization) || '—'}</Td>
              <Td className="text-ink-faint">{u.lastLoginAt ? formatDate(s(u.lastLoginAt)) : '—'}</Td>
              <Td className="text-right">
                <Button size="sm" variant={u.isActive ? 'ghost' : 'soft'} onClick={() => setToggle(u)}>{u.isActive ? t('admin.deactivate') : t('admin.activate')}</Button>
              </Td>
            </tr>
          ))}
        </Table>
        <Pager page={page} total={users.data.total} onPage={setPage} />
        </>
      )}
      {toggle && (
        <ReasonModal
          title={`${toggle.isActive ? t('admin.deactivate') : t('admin.activate')}: ${s(toggle.email)}`}
          confirmLabel={toggle.isActive ? t('admin.deactivate') : t('admin.activate')}
          danger={!!toggle.isActive}
          onClose={() => setToggle(null)}
          onConfirm={async (r) => { await adminService.setActive(s(toggle.id), !toggle.isActive, r); users.reload(); }}
        />
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title={t('admin.createStaff')} footer={
        <Button onClick={async () => {
          setErr(null);
          try {
            await adminService.createStaff({ ...form, organizationId: form.role === 'ORG_STAFF' ? form.organizationId : undefined });
            setCreating(false);
            users.reload();
          } catch (e) { setErr(toApiError(e).message); }
        }}>{t('common.save')}</Button>
      }>
        <div className="space-y-4">
          {err && <Alert tone="danger" title={err} />}
          <Input label={t('auth.email')} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label={t('auth.displayName')} value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          <Input label={t('auth.password')} hint={t('auth.passwordRule')} type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <Select label={t('admin.role')} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="ORG_STAFF">ORG_STAFF</option>
            <option value="ADMIN">ADMIN</option>
          </Select>
          {form.role === 'ORG_STAFF' && (
            <Select label={t('admin.organization')} value={form.organizationId} onChange={(e) => setForm({ ...form, organizationId: e.target.value })}>
              <option value="">—</option>
              {orgs.data?.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          )}
        </div>
      </Modal>
    </div>
  );
}

export function AdminOrganizations() {
  const { t } = useI18n();
  const { data, reload } = useAsync(() => adminService.orgs());
  const [verif, setVerif] = useState<{ org: Organization; status: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const blank = { name: '', category: 'HEALTHCARE', description: '', region: '', city: '', phone: '', email: '', website: '', operatingHours: '', languages: ['am'], isDemo: false };
  const [form, setForm] = useState(blank);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title={t('nav.adminOrgs')} intro={t('services.demoNotice')} actions={<Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('admin.addOrg')}</Button>} />
      {!data ? <Spinner /> : (
        <Table head={[t('admin.organization'), t('referral.field.serviceCategory'), t('services.region'), t('admin.verification'), t('nav.referrals'), '']} min="52rem">
          {data.map((o) => (
            <tr key={o.id}>
              <Td><span className="font-semibold">{o.name}</span><br /><span className="text-xs text-ink-faint">{o.staffCount} staff</span></Td>
              <Td>{t(`services.category.${o.category}`)}</Td>
              <Td>{o.city}, {o.region}</Td>
              <Td><VerificationBadge org={o} /></Td>
              <Td>{o.referralCount}</Td>
              <Td className="whitespace-nowrap text-right">
                {!o.isDemo && o.verificationStatus !== 'VERIFIED' && <Button size="sm" variant="soft" onClick={() => setVerif({ org: o, status: 'VERIFIED' })}>{t('admin.verify')}</Button>}
                {o.verificationStatus === 'UNVERIFIED' && !o.isDemo && <Button size="sm" variant="ghost" onClick={() => setVerif({ org: o, status: 'PENDING' })}>{t('admin.setPending')}</Button>}
                {o.verificationStatus !== 'SUSPENDED' && <Button size="sm" variant="ghost" className="text-ember-600" onClick={() => setVerif({ org: o, status: 'SUSPENDED' })}>{t('admin.suspend')}</Button>}
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {verif && (
        <ReasonModal
          title={`${verif.status}: ${verif.org.name}`}
          confirmLabel={t('common.confirm')}
          danger={verif.status === 'SUSPENDED'}
          onClose={() => setVerif(null)}
          onConfirm={async (r) => { await adminService.setVerification(verif.org.id, verif.status, r); reload(); }}
        />
      )}
      <Modal open={adding} onClose={() => setAdding(false)} size="lg" title={t('admin.addOrg')} footer={
        <Button onClick={async () => {
          setErr(null);
          try {
            await adminService.createOrg(form);
            setAdding(false);
            setForm(blank);
            reload();
          } catch (e) {
            const ae = toApiError(e);
            setErr([ae.message, ...(ae.details?.map((d) => `${d.path}: ${d.message}`) ?? [])].join(' · '));
          }
        }}>{t('common.save')}</Button>
      }>
        <div className="grid gap-4 sm:grid-cols-2">
          {err && <Alert tone="danger" className="sm:col-span-2" title={err} />}
          <Input label={t('contacts.name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label={t('referral.field.serviceCategory')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`services.category.${c}`)}</option>)}
          </Select>
          <div className="sm:col-span-2"><Textarea label={t('org.description')} className="min-h-20" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <Input label={t('services.region')} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
          <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          <Input label={t('services.hours')} value={form.operatingHours} onChange={(e) => setForm({ ...form, operatingHours: e.target.value })} />
          <Input label={t('services.phone')} optional value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label={t('services.email')} optional value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label={t('services.website')} optional value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          <Select label={t('services.languages')} multiple className="h-28" value={form.languages} onChange={(e) => setForm({ ...form, languages: Array.from(e.target.selectedOptions).map((o) => o.value) })}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </Select>
          <Checkbox label={t('admin.isDemo')} checked={form.isDemo} onChange={(e) => setForm({ ...form, isDemo: e.target.checked })} />
        </div>
      </Modal>
    </div>
  );
}

export function AdminReferrals() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const { data } = useAsync(() => adminService.referrals(page), [page]);
  return (
    <div>
      <PageHeader title={t('nav.adminReferrals')} intro={t('admin.privacyNote')} />
      {!data ? <Spinner /> : (
        <>
        <Table head={[t('org.caseCode'), t('admin.organization'), t('referral.field.serviceCategory'), t('common.status'), t('admin.hasReport'), t('common.date')]}>
          {data.items.map((r) => (
            <tr key={s(r.id)}>
              <Td className="font-mono font-semibold">{s(r.caseCode)}</Td>
              <Td>{s(r.organization)} {!!r.organizationIsDemo && <Badge tone="rose">{t('common.demo')}</Badge>}</Td>
              <Td>{t(`services.category.${s(r.serviceCategory)}`)}</Td>
              <Td><ReferralBadge status={r.status as ReferralStatus} /></Td>
              <Td>{r.hasReportAttached ? t('common.yes') : t('common.no')}</Td>
              <Td className="text-ink-faint">{formatDate(s(r.createdAt))}</Td>
            </tr>
          ))}
        </Table>
        <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

export function AdminReports() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const { data, reload } = useAsync(() => adminService.reports(page), [page]);
  const [viewing, setViewing] = useState<Row | null>(null);
  const [content, setContent] = useState<Row | null>(null);
  return (
    <div>
      <PageHeader title={t('nav.adminReports')} intro={t('admin.sensitiveWarn')} />
      {!data ? <Spinner /> : (
        <>
        <Table head={[t('reports.reference'), t('newReport.categoryLabel'), t('services.region'), t('common.status'), t('common.date'), '']} min="50rem">
          {data.items.map((r) => (
            <tr key={s(r.id)}>
              <Td className="font-mono">{s(r.referenceCode)} {!!r.isAnonymous && <Badge tone="rose">{t('admin.anonymous')}</Badge>}</Td>
              <Td>{t(`reports.category.${s(r.category)}`)}</Td>
              <Td>{s(r.region) || '—'}</Td>
              <Td>
                <select aria-label={t('admin.updateStatus')} value={s(r.status)} onChange={async (e) => { await adminService.reportStatus(s(r.id), e.target.value); reload(); }} className="rounded-lg border border-line bg-white px-2 py-1">
                  {(['RECEIVED', 'UNDER_REVIEW', 'SUPPORT_OFFERED', 'CLOSED'] as ReportStatus[]).map((st) => <option key={st} value={st}>{t(`reports.status.${st}`)}</option>)}
                </select>
              </Td>
              <Td className="text-ink-faint">{formatDate(s(r.createdAt))}</Td>
              <Td className="text-right">{!!r.hasDescription && <Button size="sm" variant="ghost" icon={<Eye className="size-4" />} onClick={() => setViewing(r)}>{t('admin.viewSensitive')}</Button>}</Td>
            </tr>
          ))}
        </Table>
        <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
      {viewing && (
        <ReasonModal
          title={`${t('admin.viewSensitive')}: ${s(viewing.referenceCode)}`}
          warn={t('admin.sensitiveWarn')}
          confirmLabel={t('admin.viewSensitive')}
          onClose={() => setViewing(null)}
          onConfirm={async (reason) => setContent(await adminService.viewReport(s(viewing.id), reason))}
        />
      )}
      <Modal open={!!content} onClose={() => setContent(null)} title={s(content?.referenceCode)}>
        {content && (
          <div className="space-y-3">
            <Alert tone="warning" title={t('admin.sensitiveWarn')} />
            <div className="flex gap-2"><Badge tone="plum">{t(`reports.category.${s(content.category)}`)}</Badge><ReportBadge status={content.status as ReportStatus} /></div>
            <p className="whitespace-pre-line rounded-xl bg-linen p-4">{s(content.description)}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminEmergencies() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const { data, reload } = useAsync(() => adminService.emergencies(page), [page]);
  useRealtime({ 'emergency:new': (() => reload()) as never, 'emergency:update': (() => reload()) as never });
  return (
    <div>
      <PageHeader title={t('nav.adminEmergencies')} intro={t('admin.privacyNote')} />
      {!data ? <Spinner /> : (
        <>
        <Table head={[t('admin.pseudonym'), t('common.status'), 'Trigger', t('sos.locationSharing'), t('admin.notifications'), t('common.date')]} min="50rem">
          {data.items.map((e) => {
            const n = e.notifications as Record<string, number>;
            return (
              <tr key={s(e.id)}>
                <Td className="font-mono">{s(e.user)}</Td>
                <Td><span className="flex flex-wrap gap-1"><EmergencyBadge status={e.status as EmergencyStatus} />{!!e.isSimulated && <Badge tone="rose">{t('common.simulated')}</Badge>}</span></Td>
                <Td>{t(`sos.trigger.${s(e.trigger)}`)}</Td>
                <Td>{e.locationShared ? t('common.yes') : t('common.no')}{e.responderAssigned ? <Badge tone="ok" className="ml-1">{t('sos.respondersTitle')}</Badge> : null}</Td>
                <Td className="text-xs">{Object.entries(n).map(([k, v]) => `${t(`sos.attempt.${k}`)}: ${v}`).join(' · ') || '—'}</Td>
                <Td className="text-ink-faint">{formatDate(s(e.activatedAt))}</Td>
              </tr>
            );
          })}
        </Table>
        <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

export function AdminAuditLogs() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const { data } = useAsync(() => adminService.auditLogs(page, action || undefined), [page, action]);
  return (
    <div>
      <PageHeader title={t('nav.adminAudit')} />
      <div className="mb-4 max-w-sm"><Input label={t('admin.action')} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder="report.view_sensitive" /></div>
      {!data ? <Spinner /> : (
        <>
          <Table head={[t('common.date'), t('admin.actor'), t('admin.action'), t('admin.target'), t('common.reason')]} min="52rem">
            {data.items.map((l) => (
              <tr key={s(l.id)}>
                <Td className="whitespace-nowrap text-ink-faint">{formatDate(s(l.createdAt))}</Td>
                <Td>{s(l.actor)}</Td>
                <Td><Badge tone={s(l.action).includes('sensitive') ? 'danger' : 'neutral'} icon={s(l.action).includes('sensitive') ? <ShieldAlert className="size-3" /> : undefined}>{s(l.action)}</Badge></Td>
                <Td className="font-mono text-xs">{s(l.targetType)} {s(l.targetId).slice(0, 8)}</Td>
                <Td>{s(l.reason) || '—'}</Td>
              </tr>
            ))}
          </Table>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-ink-faint">{data.total}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('common.back')}</Button>
              <Button size="sm" variant="outline" disabled={page * 25 >= data.total} onClick={() => setPage((p) => p + 1)}>{t('common.next')}</Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
