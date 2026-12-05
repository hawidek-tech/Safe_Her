import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, EyeOff, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n';
import { useAuth } from '../contexts/AuthContext';
import { referralService, reportService, type ReferralDraft, type ReferralPreview } from '../services';
import { toApiError } from '../services/api';
import { Alert, Button, Checkbox, Modal, RadioCard, Select, Textarea } from './ui';
import type { Organization, Report } from '../types';

/**
 * Two-step, consent-first referral:
 * 1) choose what to share (nothing is pre-selected; no report attached by default)
 * 2) review a server-generated preview of exactly what the organisation will see, then consent.
 */
export function ReferralFlow({ org, onClose }: { org: Organization; onClose: () => void }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [step, setStep] = useState<'compose' | 'review' | 'done'>('compose');
  const [draft, setDraft] = useState<ReferralDraft>({ organizationId: org.id, shareDisplayName: false, sharePhone: false, preferredContact: 'PLATFORM', message: '' });
  const [reports, setReports] = useState<Report[]>([]);
  const [preview, setPreview] = useState<ReferralPreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    reportService.list().then(setReports).catch(() => undefined);
  }, []);

  const update = (p: Partial<ReferralDraft>) => setDraft((d) => ({ ...d, ...p }));

  const toReview = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { ...draft, message: draft.message?.trim() || undefined, reportId: draft.reportId || undefined };
      setPreview(await referralService.preview(body));
      setStep('review');
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await referralService.create({ ...draft, message: draft.message?.trim() || undefined, reportId: draft.reportId || undefined });
      setStep('done');
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const fieldRows = preview
    ? ([
        ['serviceCategory', t(`services.category.${preview.fields.serviceCategory}`)],
        ['displayName', preview.fields.displayName],
        ['phone', preview.fields.phone],
        ['message', preview.fields.message],
        ['preferredContact', preview.fields.preferredContact === 'PHONE' ? t('referral.viaPhone') : t('referral.viaPlatform')],
        ['report', preview.fields.report ? `${preview.fields.report.referenceCode} · ${t(`reports.category.${preview.fields.report.category}`)}` : null],
        // Everything from the attached report that the organisation will see (security audit F2).
        ['reportPeriod', preview.fields.report?.incidentPeriod ? t(`newReport.periods.${preview.fields.report.incidentPeriod}`) : null],
        ['reportRegion', preview.fields.report?.region ?? null],
        ['reportDescription', preview.fields.report?.description ?? null],
      ] as const)
    : [];

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={step === 'done' ? t('referral.sent') : t('referral.title')}
      footer={
        step === 'compose' ? (
          <>
            <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
            <Button onClick={toReview} loading={busy}>{t('referral.preview')}</Button>
          </>
        ) : step === 'review' ? (
          <>
            <Button variant="ghost" onClick={() => setStep('compose')}>{t('common.back')}</Button>
            <Button onClick={send} disabled={!consent} loading={busy} icon={<ShieldCheck className="size-4" />}>{t('referral.send')}</Button>
          </>
        ) : (
          <Button onClick={onClose}>{t('common.close')}</Button>
        )
      }
    >
      {error && <Alert tone="danger" className="mb-4" title={error} />}
      {step === 'compose' && (
        <div className="space-y-5">
          <p className="text-ink-soft">{t('referral.intro')}</p>
          <p className="rounded-xl bg-linen px-4 py-3 font-semibold">{org.name}</p>
          {org.isDemo && <Alert tone="warning" title={t('referral.demoWarn')} />}
          <Textarea label={t('referral.message')} hint={t('referral.messageHint')} optional maxLength={1000} value={draft.message} onChange={(e) => update({ message: e.target.value })} />
          <div className="space-y-1">
            <Checkbox label={t('referral.shareName', { name: user?.displayName ?? '' })} checked={draft.shareDisplayName} onChange={(e) => update({ shareDisplayName: e.target.checked })} />
            <Checkbox
              label={t('referral.sharePhone')}
              hint={!user?.hasPhone ? <Link to="/dashboard/settings" className="underline">{t('referral.noPhone')}</Link> : user.phoneMasked}
              disabled={!user?.hasPhone}
              checked={draft.sharePhone}
              onChange={(e) => update({ sharePhone: e.target.checked, preferredContact: e.target.checked ? draft.preferredContact : 'PLATFORM' })}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">{t('referral.contactPref')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <RadioCard name="pref" value="PLATFORM" checked={draft.preferredContact === 'PLATFORM'} onChange={() => update({ preferredContact: 'PLATFORM' })} title={t('referral.viaPlatform')} />
              {draft.sharePhone && <RadioCard name="pref" value="PHONE" checked={draft.preferredContact === 'PHONE'} onChange={() => update({ preferredContact: 'PHONE' })} title={t('referral.viaPhone')} />}
            </div>
          </fieldset>
          {reports.length > 0 && (
            <Select label={t('referral.attachReport')} value={draft.reportId ?? ''} onChange={(e) => update({ reportId: e.target.value || undefined })}>
              <option value="">{t('referral.noReport')}</option>
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.referenceCode} · {t(`reports.category.${r.category}`)}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}

      {step === 'review' && preview && (
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 font-sans text-sm font-semibold uppercase tracking-wide text-plum-700">{t('referral.willShare')}</h3>
            <dl className="divide-y divide-line rounded-xl border border-line">
              {fieldRows
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 px-4 py-3 text-sm">
                    <dt className="text-ink-faint">{t(`referral.field.${k}`)}</dt>
                    <dd className="break-words font-medium">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
          <div className="rounded-xl bg-linen p-4">
            <h3 className="mb-2 flex items-center gap-2 font-sans text-sm font-semibold uppercase tracking-wide text-ink-soft">
              <EyeOff className="size-4" /> {t('referral.neverShared')}
            </h3>
            <p className="text-sm text-ink-soft">{preview.neverShared.join(' · ')}</p>
          </div>
          <Checkbox label={t('referral.consent')} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        </div>
      )}

      {step === 'done' && (
        <div className="flex flex-col items-center py-6 text-center">
          <CheckCircle2 className="size-12 text-ok" />
          <p className="mt-3 text-lg font-semibold">{t('referral.sent')}</p>
          <Link to="/dashboard/referrals" className="mt-4 font-semibold text-plum-700 underline" onClick={onClose}>
            {t('referral.listTitle')}
          </Link>
        </div>
      )}
    </Modal>
  );
}
