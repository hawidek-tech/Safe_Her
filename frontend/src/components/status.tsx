import { BadgeCheck, CircleDashed, FlaskConical, ShieldAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { Badge } from './ui';
import type { AttemptStatus, EmergencyStatus, Organization, ReferralStatus, ReportStatus } from '../types';

const emergencyTone: Record<EmergencyStatus, Parameters<typeof Badge>[0]['tone']> = {
  ACTIVATED: 'warn', PROCESSING: 'warn', NOTIFICATION_SENT: 'info', DELIVERED: 'ok', FAILED: 'danger', CANCELLED: 'neutral', RESOLVED: 'juniper',
};
export function EmergencyBadge({ status }: { status: EmergencyStatus }) {
  const { t } = useI18n();
  return <Badge tone={emergencyTone[status]}>{t(`sos.status.${status}`)}</Badge>;
}

const attemptTone: Record<AttemptStatus, Parameters<typeof Badge>[0]['tone']> = {
  QUEUED: 'neutral', ACCEPTED: 'info', SENT: 'info', DELIVERED: 'ok', FAILED: 'danger',
};
export function AttemptBadge({ status }: { status: AttemptStatus }) {
  const { t } = useI18n();
  return <Badge tone={attemptTone[status]}>{t(`sos.attempt.${status}`)}</Badge>;
}

const referralTone: Record<ReferralStatus, Parameters<typeof Badge>[0]['tone']> = {
  SUBMITTED: 'info', PENDING: 'warn', ACCEPTED: 'juniper', IN_PROGRESS: 'juniper', COMPLETED: 'ok', DECLINED: 'danger', WITHDRAWN: 'neutral',
};
export function ReferralBadge({ status }: { status: ReferralStatus }) {
  const { t } = useI18n();
  return <Badge tone={referralTone[status]}>{t(`referral.status.${status}`)}</Badge>;
}

const reportTone: Record<ReportStatus, Parameters<typeof Badge>[0]['tone']> = {
  RECEIVED: 'info', UNDER_REVIEW: 'warn', SUPPORT_OFFERED: 'juniper', CLOSED: 'neutral',
};
export function ReportBadge({ status }: { status: ReportStatus }) {
  const { t } = useI18n();
  return <Badge tone={reportTone[status]}>{t(`reports.status.${status}`)}</Badge>;
}

/** Demo records are ALWAYS labelled as demo, regardless of any status. */
export function VerificationBadge({ org }: { org: Pick<Organization, 'isDemo' | 'verificationStatus'> }) {
  const { t } = useI18n();
  if (org.isDemo)
    return (
      <Badge tone="saffron" icon={<FlaskConical className="size-3.5" aria-hidden />}>
        {t('services.demoBadge')}
      </Badge>
    );
  if (org.verificationStatus === 'VERIFIED')
    return (
      <Badge tone="ok" icon={<BadgeCheck className="size-3.5" aria-hidden />}>
        {t('services.verified')}
      </Badge>
    );
  if (org.verificationStatus === 'SUSPENDED')
    return (
      <Badge tone="danger" icon={<ShieldAlert className="size-3.5" aria-hidden />}>
        SUSPENDED
      </Badge>
    );
  return (
    <Badge tone="neutral" icon={<CircleDashed className="size-3.5" aria-hidden />}>
      {t('services.unverified')}
    </Badge>
  );
}

export function SimulatedBadge() {
  const { t } = useI18n();
  return (
    <Badge tone="saffron" icon={<FlaskConical className="size-3.5" aria-hidden />}>
      {t('common.simulated')}
    </Badge>
  );
}
