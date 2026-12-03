import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Accessibility, BadgeCheck, Clock, Globe2, Languages, Lock, Mail, MapPin, Phone, Search } from 'lucide-react';
import { LANGUAGES, useI18n } from '../i18n';
import { orgService } from '../services';
import { useOnline } from '../hooks/misc';
import { toApiError } from '../services/api';
import { Alert, Badge, Button, EmptyState, Modal, Spinner, cx } from './ui';
import { VerificationBadge } from './status';
import { SERVICE_CATEGORIES, type Organization, type ServiceCategory } from '../types';
import { ReferralFlow } from './ReferralFlow';
import { HandHeart } from 'lucide-react';
import { CATEGORY_ICONS as CATEGORY_ICON } from './categoryIcons';

function OrgCard({ org, onOpen }: { org: Organization; onOpen: () => void }) {
  const { t } = useI18n();
  return (
    <article className={cx('card flex flex-col p-5', org.isDemo && 'border-dashed')}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-plum-50 text-plum-700 [&_svg]:size-5">{CATEGORY_ICON[org.category]}</span>
        <div className="min-w-0">
          <h3 className="font-sans text-[1.02rem] font-semibold leading-snug tracking-normal text-ink">{org.name}</h3>
          <p className="text-sm text-ink-faint">{t(`services.category.${org.category}`)}</p>
        </div>
      </div>
      <div className="mt-3">
        <VerificationBadge org={org} />
      </div>
      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-soft">{org.description}</p>
      <dl className="mt-4 space-y-1.5 text-sm text-ink-soft">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 text-ink-faint" aria-hidden />
          <dt className="sr-only">{t('services.region')}</dt>
          <dd>
            {org.city}, {org.region}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <Clock className="size-4 text-ink-faint" aria-hidden />
          <dt className="sr-only">{t('services.hours')}</dt>
          <dd>{org.operatingHours}</dd>
        </div>
      </dl>
      <div className="mt-auto pt-5">
        <Button variant="outline" block onClick={onOpen}>
          {t('common.details')}
        </Button>
      </div>
    </article>
  );
}

export function OrgDetail({ org, canRefer, onRefer }: { org: Organization; canRefer: boolean; onRefer: () => void }) {
  const { t } = useI18n();
  const langName = (c: string) => LANGUAGES.find((l) => l.code === c)?.native ?? c;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Badge tone="plum">{t(`services.category.${org.category}`)}</Badge>
        <VerificationBadge org={org} />
      </div>
      {org.isDemo && <Alert tone="warning" title={t('services.demoNotice')} />}
      {!org.addressPublic && (
        <p className="flex items-center gap-2 rounded-xl bg-plum-50 px-4 py-3 text-sm text-plum-800"><Lock className="size-4" />{t('services.confidentialAddress')}</p>
      )}
      <p className="leading-relaxed text-ink-soft">{org.description}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {[
          [<MapPin key="a" />, t('services.address'), [org.address, org.city, org.region].filter(Boolean).join(', ')],
          [<Clock key="b" />, t('services.hours'), `${org.operatingHours}${org.hoursVerified ? '' : ` (${t('services.hoursUnverified')})`}`],
          [<Accessibility key="g" />, t('services.accessibility'), org.accessibilityInfo],
          [<BadgeCheck key="h" />, t('services.verified'), org.lastVerifiedAt ? t('services.lastVerified', { date: new Date(org.lastVerifiedAt).toLocaleDateString() }) : t('services.notYetVerified')],
          [<Phone key="c" />, t('services.phone'), org.phone],
          [<Mail key="d" />, t('services.email'), org.email],
          [<Globe2 key="e" />, t('services.website'), org.website],
          [<Languages key="f" />, t('services.languages'), org.languages.map(langName).join(', ')],
        ]
          .filter(([, , v]) => v)
          .map(([icon, label, value]) => (
            <div key={label as string} className="rounded-xl bg-linen p-3">
              <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-faint [&_svg]:size-3.5">
                {icon} {label}
              </dt>
              <dd className="mt-1 break-words text-sm font-medium text-ink">{value as string}</dd>
            </div>
          ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        {org.phone && !org.isDemo && (
          <a href={`tel:${org.phone.replace(/\s/g, '')}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 font-semibold text-ink hover:border-plum-300">
            <Phone className="size-4" /> {t('services.call')}
          </a>
        )}
        {canRefer &&
          (org.acceptsReferrals ? (
            <Button onClick={onRefer} icon={<HandHeart className="size-4" />}>
              {t('services.requestReferral')}
            </Button>
          ) : (
            <Badge tone="neutral">{t('services.notAccepting')}</Badge>
          ))}
      </div>
    </div>
  );
}

/** Searchable directory. `canRefer` enables the consent-based referral flow for signed-in survivors. */
export function ServiceDirectory({ canRefer = false }: { canRefer?: boolean }) {
  const { t, formatDate } = useI18n();
  const online = useOnline();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [language, setLanguage] = useState('');
  const [cities, setCities] = useState<string[]>([]);
  const category = (params.get('category') ?? '') as ServiceCategory | '';
  const [orgs, setOrgs] = useState<Organization[] | null>(null);
  const [regions, setRegions] = useState<string[]>([]);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Organization | null>(null);
  const [referTo, setReferTo] = useState<Organization | null>(null);

  useEffect(() => {
    orgService.facets().then((f) => { setRegions(f.regions); setCities(f.cities); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const handle = setTimeout(async () => {
      setError(null);
      try {
        const data = await orgService.list({ q: q.trim() || undefined, category, region: region || undefined, city: city || undefined, language: language || undefined });
        setOrgs(data);
        setCachedAt(null);
      } catch (e) {
        const cache = orgService.cached();
        if (cache) {
          const filtered = cache.data.filter(
            (o) =>
              (!category || o.category === category) &&
              (!region || o.region === region) &&
              (!city || o.city === city) &&
              (!language || o.languages.includes(language)) &&
              (!q || `${o.name} ${o.city} ${o.description}`.toLowerCase().includes(q.toLowerCase())),
          );
          setOrgs(filtered);
          setCachedAt(cache.savedAt);
        } else setError(toApiError(e).code === 'NETWORK' ? t('common.offline') : t('common.error'));
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [q, category, region, city, language, online, t]);

  const hasDemo = useMemo(() => orgs?.some((o) => o.isDemo), [orgs]);
  const setCategory = (c: string) => {
    const next = new URLSearchParams(params);
    if (c) next.set('category', c);
    else next.delete('category');
    setParams(next, { replace: true });
  };

  return (
    <div>
      <div className="card mb-5 space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_11rem_11rem]">
          <label className="relative block">
            <span className="sr-only">{t('common.search')}</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-faint" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('services.searchPlaceholder')}
              className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 focus:border-plum-500 focus:outline-none focus:ring-4 focus:ring-plum-100"
            />
          </label>
          <label className="block">
            <span className="sr-only">{t('services.region')}</span>
            <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-12 w-full rounded-xl border border-line bg-white px-3.5 focus:border-plum-500 focus:outline-none focus:ring-4 focus:ring-plum-100">
              <option value="">{t('services.allRegions')}</option>
              {regions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">{t('services.city')}</span>
            <select value={city} onChange={(e) => setCity(e.target.value)} className="h-12 w-full rounded-xl border border-line bg-white px-3.5 focus:border-plum-500 focus:outline-none focus:ring-4 focus:ring-plum-100">
              <option value="">{t('services.allCities')}</option>
              {cities.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">{t('services.language')}</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-12 w-full rounded-xl border border-line bg-white px-3.5 focus:border-plum-500 focus:outline-none focus:ring-4 focus:ring-plum-100">
              <option value="">{t('services.allLanguages')}</option>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
            </select>
          </label>
        </div>
        <div role="group" aria-label={t('services.title')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {['', ...SERVICE_CATEGORIES].map((c) => (
            <button
              key={c || 'all'}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={cx(
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors [&_svg]:size-4',
                category === c ? 'border-plum-700 bg-plum-700 text-white' : 'border-line bg-white text-ink-soft hover:border-plum-300',
              )}
            >
              {c && CATEGORY_ICON[c as ServiceCategory]}
              {c ? t(`services.category.${c}`) : t('common.all')}
            </button>
          ))}
        </div>
      </div>

      {cachedAt && <Alert tone="warning" className="mb-4" title={t('services.cachedNote', { time: formatDate(cachedAt) })} />}
      {hasDemo && <Alert tone="warning" className="mb-4" title={t('services.demoNotice')} />}
      {error && <Alert tone="danger" title={error} />}
      {!orgs && !error && <Spinner />}
      {orgs && orgs.length === 0 && <EmptyState icon={<Search />} title={t('services.empty')} />}
      {orgs && orgs.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {orgs.map((o) => (
            <OrgCard key={o.id} org={o} onOpen={() => setOpen(o)} />
          ))}
        </div>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} size="lg">
        {open && (
          <OrgDetail
            org={open}
            canRefer={canRefer}
            onRefer={() => {
              setReferTo(open);
              setOpen(null);
            }}
          />
        )}
      </Modal>
      {referTo && <ReferralFlow org={referTo} onClose={() => setReferTo(null)} />}
    </div>
  );
}
