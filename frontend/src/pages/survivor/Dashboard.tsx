import { Link } from 'react-router-dom';
import { ArrowRight, BookHeart, ClipboardList, FileLock2, HandHeart, MapPinned, NotebookPen, Settings, ShieldCheck, Users, Wifi } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useAuth } from '../../contexts/AuthContext';
import { useEmergency } from '../../contexts/EmergencyContext';
import { contactService, emergencyService, referralService } from '../../services';
import { useAsync } from '../../hooks/misc';
import { SOSButton } from '../../components/SOSButton';
import { EmergencyBadge, ReferralBadge } from '../../components/status';
import { Alert, Badge, Card, CardTitle } from '../../components/ui';
import { ReadAloud } from '../../components/brand';

function Shortcut({ to, icon, title, body, tone }: { to: string; icon: React.ReactNode; title: string; body: string; tone: string }) {
  return (
    <Link to={to} className="card group flex items-start gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl [&_svg]:size-5 ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 font-semibold text-ink">
          {title} <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft">{body}</span>
      </span>
    </Link>
  );
}

export default function Dashboard() {
  const { t, formatDate } = useI18n();
  const { user } = useAuth();
  const { trigger, settings, active } = useEmergency();
  const contacts = useAsync(() => contactService.list());
  const events = useAsync(() => emergencyService.list(), [active?.status]);
  const referrals = useAsync(() => referralService.list());
  const activeContacts = contacts.data?.filter((c) => c.isActive) ?? [];
  const live = active && !['CANCELLED', 'RESOLVED'].includes(active.status);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-[1.9rem] font-semibold sm:text-4xl">{t('dashboard.greeting', { name: user?.displayName ?? '' })}</h1>
        <p className="text-ink-soft">{t('dashboard.subtitle')}</p>
      </header>

      {live && (
        <Alert tone="danger" title={t('sos.activeTitle')}>
          <Link to="/dashboard/emergency" className="font-semibold underline">{t('common.view')}</Link>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card className="flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_0%,var(--color-ember-50),transparent_70%)] py-8">
          <SOSButton onActivate={trigger} holdMs={settings?.device.holdToActivateMs} rapidPress={settings?.device.rapidPressEnabled ?? true} />
          <Link to="/dashboard/emergency" className="mt-2 text-sm font-semibold text-plum-700 hover:underline">
            {t('nav.emergency')} →
          </Link>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardTitle icon={<Users className="size-4" />} action={<Link to="/dashboard/contacts" className="text-sm font-semibold text-plum-700 hover:underline">{t('dashboard.manage')}</Link>}>
              {t('dashboard.contactsCard')}
            </CardTitle>
            {contacts.data && activeContacts.length === 0 ? (
              <Alert tone="warning" title={t('dashboard.contactsNone')}>
                <Link to="/dashboard/contacts" className="font-semibold underline">{t('dashboard.addContact')}</Link>
              </Alert>
            ) : (
              <>
                <p className="mb-3 text-sm text-ink-soft">{t('dashboard.contactsCount', { count: activeContacts.length })}</p>
                <ul className="flex flex-wrap gap-2">
                  {activeContacts.map((c) => (
                    <li key={c.id} className="inline-flex items-center gap-2 rounded-full bg-linen py-1 pl-1 pr-3 text-sm">
                      <span className="grid size-7 place-items-center rounded-full bg-plum-100 text-xs font-bold text-plum-800">{c.name[0]?.toUpperCase()}</span>
                      {c.name}
                      {c.verified && <ShieldCheck className="size-3.5 text-ok" aria-label={t('contacts.verified')} />}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
          <Card>
            <CardTitle icon={<BookHeart className="size-4" />}>{t('dashboard.safetyCard')}</CardTitle>
            <p className="text-sm leading-relaxed text-ink-soft">{t('quickExit.note')}</p>
            <ReadAloud className="-ml-2 mt-2" text={t('quickExit.note')} />
          </Card>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Shortcut to="/dashboard/reports/new" icon={<FileLock2 />} title={t('dashboard.reportCard')} body={t('dashboard.reportBody')} tone="bg-plum-50 text-plum-700" />
        <Shortcut to="/dashboard/services" icon={<HandHeart />} title={t('dashboard.servicesCard')} body={t('dashboard.servicesBody')} tone="bg-rose-50 text-rose-700" />
        <Shortcut to="/dashboard/settings" icon={<Settings />} title={t('dashboard.settingsCard')} body={`${t('settings.language')} · ${t('settings.accessibility')}`} tone="bg-sand text-ink-soft" />
        <Shortcut to="/dashboard/safety-plan" icon={<NotebookPen />} title={t('dashboard2.safetyPlanCard')} body={t('dashboard2.safetyPlanBody')} tone="bg-plum-50 text-plum-700" />
        <Shortcut to="/dashboard/nearby" icon={<MapPinned />} title={t('dashboard2.nearbyCard')} body={t('dashboard2.nearbyBody')} tone="bg-ok-bg text-ok" />
        <Shortcut to="/digital-safety" icon={<Wifi />} title={t('dashboard2.digitalCard')} body={t('dashboard2.digitalBody')} tone="bg-rose-50 text-rose-700" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<ClipboardList className="size-4" />}>{t('dashboard.recentActivity')}</CardTitle>
          {events.data?.length ? (
            <ul className="divide-y divide-line">
              {events.data.slice(0, 4).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    {formatDate(e.activatedAt)} <span className="text-ink-faint">· {t(`sos.trigger.${e.trigger}`)}</span>
                  </span>
                  <EmergencyBadge status={e.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-faint">{t('dashboard.noActivity')}</p>
          )}
        </Card>
        <Card>
          <CardTitle icon={<HandHeart className="size-4" />} action={<Link to="/dashboard/referrals" className="text-sm font-semibold text-plum-700 hover:underline">{t('common.view')}</Link>}>
            {t('dashboard.referralsCard')}
          </CardTitle>
          {referrals.data?.length ? (
            <ul className="divide-y divide-line">
              {referrals.data.slice(0, 4).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="min-w-0 truncate">
                    {r.organization.name} {r.organization.isDemo && <Badge tone="rose">{t('common.demo')}</Badge>}
                  </span>
                  <ReferralBadge status={r.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-faint">{t('dashboard.referralsNone')}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
