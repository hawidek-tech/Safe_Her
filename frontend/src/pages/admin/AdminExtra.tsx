import { useState } from 'react';
import { BadgeCheck, CheckCircle2, Clock, Database, Eye, FlaskConical, PhoneCall, ShieldCheck } from 'lucide-react';
import { LANGUAGES, useI18n } from '../../i18n';
import { adminService } from '../../services';
import { toApiError } from '../../services/api';
import { useAsync, useRealtime } from '../../hooks/misc';
import { Alert, Badge, Button, Card, CardTitle, Modal, PageHeader, Spinner, Stat, cx } from '../../components/ui';
import { Pager, ReasonModal, Table, Td } from './AdminPages';
import type { ResponderStatus } from '../../types';

const STATUS_TONE: Record<ResponderStatus, 'info' | 'warn' | 'ok' | 'danger'> = {
  APPLIED: 'info', UNDER_REVIEW: 'warn', APPROVED: 'ok', REJECTED: 'danger', SUSPENDED: 'danger', REVOKED: 'danger',
};
const ACTIONS_FOR: Record<ResponderStatus, string[]> = {
  APPLIED: ['START_REVIEW', 'VERIFY_IDENTITY', 'SET_TRAINING', 'APPROVE', 'REJECT'],
  UNDER_REVIEW: ['VERIFY_IDENTITY', 'SET_TRAINING', 'APPROVE', 'REJECT'],
  APPROVED: ['RENEW', 'SUSPEND', 'REVOKE'],
  REJECTED: [],
  SUSPENDED: ['REVOKE'],
  REVOKED: [],
};

function ResponderReview({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, formatDate } = useI18n();
  const detail = useAsync(() => adminService.responder(id), [id]);
  const [action, setAction] = useState<string | null>(null);
  const d = detail.data;
  return (
    <Modal open onClose={onClose} size="lg" title={d ? d.applicant.displayName : t('common.loading')}>
      {!d ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge tone={STATUS_TONE[d.status]}>{t(`responder.status.${d.status}`)}</Badge>
            <Badge tone="plum">{d.type === 'VOLUNTEER' ? t('responder.volunteer') : t('responder.supportWorker')}</Badge>
            {d.organization && <Badge>{d.organization.name}</Badge>}
          </div>
          <p className="text-sm text-ink-soft">{d.applicant.email}</p>
          <dl className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-xl bg-linen p-3"><dt className="text-ink-faint">{t('adminResp.identity')}</dt><dd className="font-semibold">{d.identityVerified ? t('adminResp.verified') : t('adminResp.notVerified')}</dd></div>
            <div className="rounded-xl bg-linen p-3"><dt className="text-ink-faint">{t('adminResp.training')}</dt><dd className="font-semibold">{t(`responder.trainingStatus.${d.trainingStatus}`)}</dd></div>
            <div className="rounded-xl bg-linen p-3"><dt className="text-ink-faint">{t('responder.serviceAreas')}</dt><dd className="font-semibold">{d.serviceAreas.join(', ')}</dd></div>
            <div className="rounded-xl bg-linen p-3"><dt className="text-ink-faint">{t('responder.languages')}</dt><dd className="font-semibold">{d.languages.map((l) => LANGUAGES.find((x) => x.code === l)?.native ?? l).join(', ')}</dd></div>
            {d.verificationExpiresAt && <div className="rounded-xl bg-linen p-3 sm:col-span-2"><dt className="text-ink-faint">{t('adminResp.expires')}</dt><dd className="font-semibold">{formatDate(d.verificationExpiresAt, { dateStyle: 'medium' })}</dd></div>}
          </dl>
          <div>
            <p className="mb-1 text-sm font-semibold">{t('adminResp.qualifications')}</p>
            <p className="whitespace-pre-line rounded-xl border border-line p-3 text-sm">{d.qualifications}</p>
          </div>
          {d.decisionReason && <Alert tone="neutral" title={`${t('common.reason')}: ${d.decisionReason}`} />}
          {['APPLIED', 'UNDER_REVIEW'].includes(d.status) && <p className="text-xs text-ink-faint">{t('adminResp.approveNeeds')}</p>}
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            {ACTIONS_FOR[d.status].map((a) => (
              <Button
                key={a}
                size="sm"
                variant={a === 'APPROVE' || a === 'RENEW' ? 'primary' : a === 'REJECT' || a === 'SUSPEND' || a === 'REVOKE' ? 'danger' : 'soft'}
                disabled={a === 'APPROVE' && (!d.identityVerified || d.trainingStatus !== 'COMPLETED')}
                onClick={() => setAction(a)}
              >
                {t(`adminResp.actions.${a}`)}
              </Button>
            ))}
          </div>
        </div>
      )}
      {action && (
        <ReasonModal
          title={t(`adminResp.actions.${action}`)}
          confirmLabel={t('common.confirm')}
          danger={['REJECT', 'SUSPEND', 'REVOKE'].includes(action)}
          onClose={() => setAction(null)}
          onConfirm={async (reason) => {
            await adminService.reviewResponder(id, { action, reason, ...(action === 'SET_TRAINING' ? { trainingStatus: 'COMPLETED' } : {}) });
            detail.reload();
          }}
        />
      )}
    </Modal>
  );
}

export function AdminResponders() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data, reload } = useAsync(() => adminService.responders(page, status || undefined), [page, status]);
  const [open, setOpen] = useState<string | null>(null);
  useRealtime({ 'responder:application': (() => reload()) as never });
  return (
    <div>
      <PageHeader title={t('adminResp.title')} intro={t('adminResp.intro')} />
      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'APPLIED', 'UNDER_REVIEW', 'APPROVED', 'SUSPENDED', 'REJECTED', 'REVOKED'].map((s) => (
          <button key={s || 'all'} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }} className={cx('h-9 rounded-full border px-3.5 text-sm font-medium', status === s ? 'border-plum-700 bg-plum-700 text-white' : 'border-line bg-white text-ink-soft')}>
            {s ? t(`responder.status.${s}`) : t('common.all')}
          </button>
        ))}
      </div>
      {!data ? <Spinner /> : (
        <>
          <Table head={[t('adminResp.applicant'), t('adminResp.type'), t('adminResp.identity'), t('adminResp.training'), t('common.status'), t('common.date'), '']} min="56rem">
            {data.items.map((r) => (
              <tr key={r.id}>
                <Td><span className="font-semibold">{r.applicant.displayName}</span><br /><span className="text-xs text-ink-faint">{r.applicant.email}</span></Td>
                <Td>{r.type === 'VOLUNTEER' ? t('responder.volunteer') : t('responder.supportWorker')}</Td>
                <Td>{r.identityVerified ? <BadgeCheck className="size-4 text-ok" aria-label={t('adminResp.verified')} /> : <Clock className="size-4 text-warn" aria-label={t('adminResp.notVerified')} />}</Td>
                <Td>{t(`responder.trainingStatus.${r.trainingStatus}`)}</Td>
                <Td><Badge tone={STATUS_TONE[r.status]}>{t(`responder.status.${r.status}`)}</Badge>{r.isAvailable && <Badge tone="ok" className="ml-1">{t('responder.available')}</Badge>}</Td>
                <Td className="text-ink-faint">{formatDate(r.createdAt, { dateStyle: 'medium' })}</Td>
                <Td className="text-right"><Button size="sm" variant="soft" icon={<ShieldCheck className="size-4" />} onClick={() => setOpen(r.id)}>{t('adminResp.review')}</Button></Td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
      {open && <ResponderReview id={open} onClose={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

export function AdminCallbacks() {
  const { t, formatDate } = useI18n();
  const [page, setPage] = useState(1);
  const { data, reload } = useAsync(() => adminService.callbacks(page), [page]);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  useRealtime({ 'callback:new': (() => reload()) as never });
  return (
    <div>
      <PageHeader title={t('callbacks.title')} intro={t('callbacks.intro')} />
      <Alert tone="info" className="mb-4" title={t('callbacks.safeCall')} />
      {err && <Alert tone="danger" className="mb-4" title={err} />}
      {!data ? <Spinner /> : (
        <>
          <Table head={[t('callbacks.phone'), t('common.status'), 'Topic', t('callbacks.channel'), t('settings.language'), t('common.date'), '']} min="56rem">
            {data.items.map((c) => (
              <tr key={c.id}>
                <Td className="font-mono">
                  {revealed[c.id] ? <a href={`tel:${revealed[c.id]}`} className="font-semibold text-plum-700 underline">{revealed[c.id]}</a> : c.phoneMasked}
                  {!revealed[c.id] && (
                    <Button size="sm" variant="ghost" icon={<Eye className="size-3.5" />} onClick={async () => {
                      try {
                        const r = await adminService.revealCallback(c.id);
                        setRevealed((x) => ({ ...x, [c.id]: r.phone }));
                      } catch (e) { setErr(toApiError(e).message); }
                    }}>{t('callbacks.reveal')}</Button>
                  )}
                </Td>
                <Td><Badge tone={c.status === 'PENDING' ? 'warn' : c.status === 'COMPLETED' ? 'ok' : 'neutral'}>{t(`callbacks.status.${c.status}`)}</Badge>{c.isSimulated && <Badge tone="rose" className="ml-1" icon={<FlaskConical className="size-3" />}>{t('common.simulated')}</Badge>}</Td>
                <Td>{t(`callbacks.topic.${c.topic}`)}</Td>
                <Td>{c.channel}</Td>
                <Td>{LANGUAGES.find((l) => l.code === c.language)?.native ?? c.language}</Td>
                <Td className="text-ink-faint">{formatDate(c.createdAt)}</Td>
                <Td className="whitespace-nowrap text-right">
                  {c.status === 'PENDING' && <Button size="sm" variant="soft" icon={<PhoneCall className="size-3.5" />} onClick={async () => { await adminService.updateCallback(c.id, 'IN_PROGRESS'); reload(); }}>{t('callbacks.start')}</Button>}
                  {c.status === 'IN_PROGRESS' && <Button size="sm" variant="soft" icon={<CheckCircle2 className="size-3.5" />} onClick={async () => { await adminService.updateCallback(c.id, 'COMPLETED'); reload(); }}>{t('callbacks.done')}</Button>}
                  {['PENDING', 'IN_PROGRESS'].includes(c.status) && <Button size="sm" variant="ghost" onClick={async () => { await adminService.updateCallback(c.id, 'CANCELLED'); reload(); }}>{t('callbacks.cancel')}</Button>}
                </Td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}

export function AdminSystem() {
  const { t, formatDate } = useI18n();
  const { data } = useAsync(() => adminService.systemHealth());
  if (!data) return <Spinner />;
  const h = data as {
    mode: string;
    database: { ok: boolean; latencyMs: number };
    integrations: Record<string, { provider?: string; simulated?: boolean }> & { simulatorEnabled: boolean; assistant: { provider: string } };
    queues: { pendingCallbacks: number; pendingResponders: number; expiringResponders: number; activeAssignments: number };
    lastRetentionRun: string | null;
    uptimeSec: number;
  };
  return (
    <div className="space-y-6">
      <PageHeader title={t('system.title')} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t('system.db')} value={h.database.ok ? 'OK' : '!'} hint={t('system.latency', { ms: h.database.latencyMs })} icon={<Database className="size-5" />} tone={h.database.ok ? 'plum' : 'ember'} />
        <Stat label={t('system.mode')} value={h.mode.toUpperCase()} icon={<FlaskConical className="size-5" />} tone="rose" />
        <Stat label={t('system.uptime')} value={`${Math.round(h.uptimeSec / 60)} min`} icon={<Clock className="size-5" />} tone="info" />
        <Stat label={t('system.lastRetention')} value={h.lastRetentionRun ? formatDate(h.lastRetentionRun, { timeStyle: 'short' }) : t('system.never')} icon={<ShieldCheck className="size-5" />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>{t('system.queues')}</CardTitle>
          <ul className="space-y-2 text-sm">
            {(['pendingCallbacks', 'pendingResponders', 'expiringResponders', 'activeAssignments'] as const).map((k) => (
              <li key={k} className="flex justify-between rounded-xl bg-linen px-3 py-2"><span>{t(`system.${k}`)}</span><span className="font-semibold">{h.queues[k]}</span></li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle>{t('system.integrations')}</CardTitle>
          <ul className="space-y-2 text-sm">
            {(['SMS', 'PUSH', 'VOICE', 'ivr'] as const).map((k) => (
              <li key={k} className="flex items-center justify-between rounded-xl bg-linen px-3 py-2">
                <span>{k.toUpperCase()}</span>
                <Badge tone={h.integrations[k]?.simulated ? 'rose' : 'ok'}>{h.integrations[k]?.simulated ? t('admin.simulated') : h.integrations[k]?.provider}</Badge>
              </li>
            ))}
            <li className="flex items-center justify-between rounded-xl bg-linen px-3 py-2"><span>AI</span><Badge tone="plum">{h.integrations.assistant.provider}</Badge></li>
            <li className="flex items-center justify-between rounded-xl bg-linen px-3 py-2"><span>Simulator</span><Badge>{h.integrations.simulatorEnabled ? 'on' : 'off'}</Badge></li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
