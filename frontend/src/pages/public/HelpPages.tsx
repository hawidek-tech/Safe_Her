import { useEffect, useMemo, useState } from 'react';
import { Accessibility, Info, List, LocateFixed, Map as MapIcon, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { LANGUAGES, useI18n } from '../../i18n';
import { orgService } from '../../services';
import { getLocationOnce } from '../../hooks/misc';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner, cx } from '../../components/ui';
import { ReadAloud } from '../../components/brand';
import { VerificationBadge } from '../../components/status';
import { CATEGORY_ICONS } from '../../components/categoryIcons';
import { SERVICE_CATEGORIES, type Organization, type ServiceCategory } from '../../types';

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Schematic map: plots published service locations relative to each other (and the user, if shared). No tiles, no third parties. */
function SchematicMap({ orgs, me }: { orgs: (Organization & { km: number | null })[]; me: { lat: number; lng: number } | null }) {
  const { t } = useI18n();
  const pts = orgs.filter((o) => o.latitude !== null && o.longitude !== null);
  const all = [...pts.map((o) => ({ lat: o.latitude!, lng: o.longitude! })), ...(me ? [me] : [])];
  if (!all.length) return <EmptyState icon={<MapIcon />} title={t('nearby.none')} />;
  const lats = all.map((p) => p.lat);
  const lngs = all.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const W = 600;
  const H = 400;
  const pad = 40;
  const x = (lng: number) => pad + ((lng - minLng) / Math.max(0.01, maxLng - minLng)) * (W - 2 * pad);
  const y = (lat: number) => H - pad - ((lat - minLat) / Math.max(0.01, maxLat - minLat)) * (H - 2 * pad);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('nearby.mapView')} className="w-full rounded-2xl border border-line bg-[radial-gradient(circle,var(--color-plum-50),white)]">
        {[1, 2, 3].map((i) => <line key={i} x1={0} x2={W} y1={(H / 4) * i} y2={(H / 4) * i} stroke="var(--color-line)" strokeDasharray="3 6" />)}
        {pts.map((o) => (
          <g key={o.id}>
            <title>{`${o.name} — ${t(`services.category.${o.category}`)}${o.km !== null ? ` · ${t('nearby.kmAway', { km: o.km.toFixed(1) })}` : ''}`}</title>
            <circle cx={x(o.longitude!)} cy={y(o.latitude!)} r={9} fill={o.isDemo ? 'var(--color-rose-400)' : 'var(--color-plum-600)'} stroke="white" strokeWidth={2} />
            <text x={x(o.longitude!) + 12} y={y(o.latitude!) + 4} fontSize="12" fill="var(--color-ink-soft)">{o.city}</text>
          </g>
        ))}
        {me && (
          <g>
            <circle cx={x(me.lng)} cy={y(me.lat)} r={16} fill="var(--color-ok)" opacity={0.18} />
            <circle cx={x(me.lng)} cy={y(me.lat)} r={7} fill="var(--color-ok)" stroke="white" strokeWidth={2} />
            <text x={x(me.lng) + 12} y={y(me.lat) - 8} fontSize="12" fontWeight="600" fill="var(--color-ok)">{t('nearby.you')}</text>
          </g>
        )}
      </svg>
      <figcaption className="mt-2 flex items-center gap-1.5 text-xs text-ink-faint"><Info className="size-3.5" />{t('nearby.mapNote')}</figcaption>
    </figure>
  );
}

/** Nearby Help Finder. The survivor's position is used only in the browser to sort results. */
export function NearbyHelp() {
  const { t } = useI18n();
  const [orgs, setOrgs] = useState<Organization[] | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [category, setCategory] = useState<ServiceCategory | ''>('');
  const [city, setCity] = useState('');
  const [language, setLanguage] = useState('');

  useEffect(() => {
    orgService.list({}).then(setOrgs).catch(() => setOrgs(orgService.cached()?.data ?? []));
  }, []);

  const cities = useMemo(() => [...new Set((orgs ?? []).map((o) => o.city))].sort(), [orgs]);
  const rows = useMemo(
    () =>
      (orgs ?? [])
        .filter((o) => (!category || o.category === category) && (!city || o.city === city) && (!language || o.languages.includes(language)))
        .map((o) => ({ ...o, km: me && o.latitude !== null && o.longitude !== null ? distanceKm(me, { lat: o.latitude, lng: o.longitude }) : null }))
        .sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9) || Number(a.isDemo) - Number(b.isDemo)),
    [orgs, category, city, language, me],
  );

  const locate = async () => {
    setLocating(true);
    setGeoMsg(null);
    const r = await getLocationOnce(10_000);
    setLocating(false);
    if (r.ok && typeof r.location.lat === 'number' && typeof r.location.lng === 'number') {
      setMe({ lat: r.location.lat, lng: r.location.lng });
      setGeoMsg(t('nearby.usingLocation'));
    } else setGeoMsg(t('nearby.denied'));
  };

  const select = 'h-11 rounded-xl border border-line bg-white px-3 text-sm focus:border-plum-500 focus:outline-none focus:ring-4 focus:ring-plum-100';
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageHeader title={t('nearby.title')} intro={t('nearby.intro')} actions={<ReadAloud text={t('nearby.intro')} />} />
      <Card className="mb-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<LocateFixed className="size-4" />} onClick={locate} loading={locating} variant={me ? 'soft' : 'primary'}>{t('nearby.useLocation')}</Button>
          <select aria-label={t('services.title')} className={select} value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory | '')}>
            <option value="">{t('common.all')}</option>
            {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`services.category.${c}`)}</option>)}
          </select>
          <select aria-label={t('services.city')} className={select} value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">{t('services.allCities')}</option>
            {cities.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label={t('services.language')} className={select} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">{t('services.allLanguages')}</option>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </select>
          <div role="tablist" className="ml-auto inline-flex rounded-xl border border-line bg-white p-1">
            {(['list', 'map'] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold', view === v ? 'bg-plum-700 text-white' : 'text-ink-soft')}>
                {v === 'list' ? <List className="size-4" /> : <MapIcon className="size-4" />}
                {v === 'list' ? t('nearby.listView') : t('nearby.mapView')}
              </button>
            ))}
          </div>
        </div>
        {geoMsg && <p className="text-sm text-ink-soft">{geoMsg}</p>}
        <p className="flex items-start gap-2 text-sm text-ink-faint"><ShieldAlert className="mt-0.5 size-4 shrink-0" />{t('nearby.respondersNote')}</p>
      </Card>
      {rows.some((o) => o.isDemo) && <Alert tone="warning" className="mb-4" title={t('services.demoNotice')} />}
      {!orgs ? (
        <Spinner />
      ) : view === 'map' ? (
        <SchematicMap orgs={rows} me={me} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<MapPin />} title={t('nearby.none')} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((o) => (
            <li key={o.id} className="card flex gap-4 p-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-plum-50 text-plum-700 [&_svg]:size-5">{CATEGORY_ICONS[o.category]}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold leading-snug">{o.name}</p>
                  {o.km !== null ? <Badge tone="plum">{t('nearby.kmAway', { km: o.km.toFixed(1) })}</Badge> : <Badge>{t('nearby.noCoords')}</Badge>}
                </div>
                <p className="text-sm text-ink-faint">{t(`services.category.${o.category}`)} · {o.city}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2"><VerificationBadge org={o} /></div>
                {o.accessibilityInfo && <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-soft"><Accessibility className="size-3.5" />{o.accessibilityInfo}</p>}
                <p className="mt-1 text-xs text-ink-faint">{o.operatingHours}{o.hoursVerified ? '' : ` · ${t('services.hoursUnverified')}`} · {o.languages.map((l) => LANGUAGES.find((x) => x.code === l)?.native ?? l).join(', ')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.phone && !o.isDemo && <a href={`tel:${o.phone.replace(/\s/g, '')}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold"><Phone className="size-3.5" />{t('services.call')}</a>}
                  {o.latitude !== null && !o.isDemo && (
                    <a href={`https://www.openstreetmap.org/?mlat=${o.latitude}&mlon=${o.longitude}#map=16/${o.latitude}/${o.longitude}`} target="_blank" rel="noreferrer noopener" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold">
                      <MapPin className="size-3.5" />{t('nearby.openMap')}
                    </a>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DigitalSafety() {
  const { t, raw } = useI18n();
  const topics = raw<{ h: string; p: string }[]>('digital.topics');
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <PageHeader title={t('digital.title')} intro={t('digital.intro')} actions={<ReadAloud text={[t('digital.intro'), t('digital.caution'), ...topics.map((x) => `${x.h}. ${x.p}`)].join(' ')} />} />
      <Alert tone="warning" className="mb-6" title={t('digital.caution')} />
      <div className="grid gap-4 md:grid-cols-2">
        {topics.map((x) => (
          <section key={x.h} className="card p-6">
            <h2 className="font-sans text-lg font-semibold tracking-normal">{x.h}</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">{x.p}</p>
          </section>
        ))}
      </div>
      <p className="mt-6 rounded-2xl bg-plum-50 p-5 text-sm text-plum-800">{t('digital.evidenceNote')}</p>
    </div>
  );
}
