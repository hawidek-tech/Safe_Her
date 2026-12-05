import { useState } from 'react';
import { CloudOff, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n';
import type { useReportDraft } from '../hooks/useReportDraft';
import { DRAFT_TTL_DAYS } from '../utils/reportDrafts';
import { Alert, Button, Modal } from './ui';

type Draft<F, R> = ReturnType<typeof useReportDraft<F, R>>;

/**
 * Shows the honest state of a saved draft / pending submission with the actions that make sense for it.
 * "Submitted" is rendered by the form itself (it shows the one-time code).
 */
export function ReportDraftPanel<F, R>({ draft, resumed, onResume }: { draft: Draft<F, R>; resumed: boolean; onResume: (fields: F, step: number) => void }) {
  const { t, formatDate } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const s = draft.state;
  if (!draft.ready) return null;

  const del = (
    <Button variant="ghost" size="sm" className="text-ember-600" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>{t('drafts.remove')}</Button>
  );
  const modal = (
    <Modal
      open={confirm}
      onClose={() => setConfirm(false)}
      title={t('drafts.remove')}
      footer={
        <>
          <Button variant="ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" onClick={async () => { await draft.remove(); setConfirm(false); }}>{t('common.delete')}</Button>
        </>
      }
    >
      <p className="text-ink-soft">{t('drafts.removeConfirm')}</p>
      {s?.attempted && <Alert tone="warning" className="mt-3" title={t('drafts.attemptedWarn')} />}
    </Modal>
  );
  const note = <p className="mt-2 text-xs text-ink-faint">{draft.persistent ? t('drafts.privacyNote', { days: DRAFT_TTL_DAYS }) : t('drafts.unavailable')}</p>;

  let body: React.ReactNode = null;
  if (s?.status === 'draft' && !resumed && s.fields) {
    body = (
      <Alert tone="info" title={t('drafts.resumeTitle')}>
        <p>{t('drafts.resumeBody', { time: formatDate(new Date(s.updatedAt)) })}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onResume(s.fields as F, s.step)}>{t('drafts.resume')}</Button>
          {del}
        </div>
      </Alert>
    );
  } else if (s?.status === 'queued') {
    body = (
      <Alert tone="warning" title={<span className="flex items-center gap-2"><CloudOff className="size-4" />{t('drafts.status.queued')}</span>}>
        <p>{t('drafts.queuedBody')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" icon={<RefreshCw className="size-4" />} onClick={() => draft.sendNow()}>{t('drafts.sendNow')}</Button>
          {del}
        </div>
      </Alert>
    );
  } else if (s?.status === 'sending') {
    body = <Alert tone="info" role="status" title={t('drafts.status.sending')}>{t('drafts.sendingBody')}</Alert>;
  } else if (s?.status === 'failed') {
    body = (
      <Alert tone="danger" title={t('drafts.status.failed')}>
        <p>{t('drafts.failedBody', { error: s.error ?? t('common.error') })}</p>
        <p className="mt-1">{s.editable ? t('drafts.failedEdit') : t('drafts.failedRetry')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {s.editable ? (
            <Button size="sm" icon={<Pencil className="size-4" />} onClick={async () => { const d = await draft.edit(); if (d?.fields) onResume(d.fields, d.step); }}>{t('drafts.edit')}</Button>
          ) : (
            <Button size="sm" icon={<RefreshCw className="size-4" />} onClick={() => draft.sendNow()}>{t('common.retry')}</Button>
          )}
          {del}
        </div>
      </Alert>
    );
  }

  return (
    <div className="mb-5" aria-live="polite">
      {body}
      {note}
      {modal}
    </div>
  );
}
