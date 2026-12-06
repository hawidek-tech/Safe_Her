import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2, Circle, FlaskConical, Info, LifeBuoy, MapPin, MapPinOff, Mic, MicOff, Phone, Power, Smartphone, Square, Users, XCircle, Zap,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { useEmergency } from '../../contexts/EmergencyContext';
import { contactService, emergencyService } from '../../services';
import { useAsync } from '../../hooks/misc';
import { useVoiceTrigger } from '../../hooks/useVoiceTrigger';
import { SOSButton } from '../../components/SOSButton';
import { AttemptBadge, EmergencyBadge } from '../../components/status';
import { Alert, Badge, Button, Card, CardTitle, Checkbox, Input, PageHeader, cx } from '../../components/ui';
import { useIsDemo, useSystem } from '../../contexts/SystemContext';
import { ReadAloud } from '../../components/brand';
import type { EmergencyEvent } from '../../types';

const LIVE = ['ACTIVATED', 'PROCESSING', 'NOTIFICATION_SENT', 'DELIVERED', 'FAILED'];

function Timeline({ ev }: { ev: EmergencyEvent }) {
  const { t, formatDate } = useI18n();
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {ev.notifications.map((n) => (
        <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <p className="font-medium text-ink">
              {n.contactName} <span className="font-normal text-ink-faint">· {t(`sos.channel.${n.channel}`)} · {t(`sos.purpose.${n.purpose}`)}</span>
            </p>
            <p className="text-xs text-ink-faint">
              {formatDate(n.deliveredAt ?? n.failedAt ?? n.sentAt ?? n.acceptedAt ?? n.queuedAt, { timeStyle: 'medium' })}
              {n.error ? ` · ${n.error}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {n.isSimulated && (
              <Badge tone="rose" icon={<FlaskConical className="size-3" />}>
                {t('common.simulated')}
              </Badge>
            )}
            <AttemptBadge status={n.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RespondersPanel({ ev }: { ev: EmergencyEvent }) {
  const { t } = useI18n();
  const isDemo = useIsDemo();
  if (!ev.responderAssist) return null;
  const { assigned, offered } = ev.responders;
  return (
    <Card className="border-plum-200">
      <CardTitle icon={<LifeBuoy className="size-4" />}>{t('sos.respondersTitle')}</CardTitle>
      {assigned.length > 0 ? (
        <ul className="space-y-2">
          {assigned.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-plum-50 px-4 py-3">
              <span className="font-semibold">
                {t('sos.responderAssigned', { name: a.firstName, type: t(`sos.responderType.${a.type}`) })}
                {a.organization && <span className="font-normal text-ink-soft"> · {t('sos.responderOrg', { org: a.organization })}</span>}
              </span>
              <Badge tone="ok">{t(`sos.responderStatus.${a.status}`)}</Badge>
            </li>
          ))}
        </ul>
      ) : offered > 0 ? (
        <p className="flex items-center gap-2 text-sm text-ink-soft" role="status"><span className="pulse-dot size-2 rounded-full bg-plum-500" />{t('sos.respondersSearching', { count: offered })}</p>
      ) : (
        <Alert tone="neutral" title={t('sos.respondersNone')} />
      )}
      {isDemo && <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint"><FlaskConical className="size-3.5" />{t('sos.respondersDemo')}</p>}
    </Card>
  );
}

function AudioRecorder({ eventId, allowed }: { eventId: string; allowed: boolean }) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'recording' | 'uploading' | 'saved' | 'error'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;
  const serverCanStore = useSystem()?.audioAvailable !== false;

  useEffect(() => {
    if (state !== 'recording') return;
    const id = setInterval(() => setSecs(Math.round((Date.now() - started.current) / 1000)), 500);
    return () => clearInterval(id);
  }, [state]);
  useEffect(() => () => rec.current?.stream.getTracks().forEach((tr) => tr.stop()), []);

  if (!allowed)
    return (
      <Alert tone="neutral" title={t('audio.consentNeeded')}>
        <Link to="/dashboard/settings" className="font-semibold underline">{t('nav.settings')}</Link>
      </Alert>
    );
  if (!supported) return <Alert tone="neutral" title={t('audio.unsupported')} />;
  if (!serverCanStore) return <Alert tone="neutral" title={t('audio.unavailable')} />;

  const start = async () => {
    setMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setState('uploading');
        try {
          await emergencyService.uploadAudio(eventId, new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }), (Date.now() - started.current) / 1000);
          setState('saved');
          setMsg(t('audio.saved'));
        } catch {
          setState('error');
          setMsg(t('audio.failed'));
        }
      };
      rec.current = r;
      started.current = Date.now();
      setSecs(0);
      r.start(1000);
      setState('recording');
    } catch {
      setState('error');
      setMsg(t('audio.denied'));
    }
  };

  return (
    <div className="space-y-3">
      {state === 'recording' ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-ember-500 bg-ember-50 px-4 py-3" role="status">
          <span className="flex items-center gap-2 font-semibold text-ember-700">
            <Circle className="pulse-dot size-3 fill-ember-600 text-ember-600" /> {t('audio.recording')} · {secs}s
          </span>
          <Button variant="danger" size="sm" icon={<Square className="size-3.5" />} onClick={() => rec.current?.stop()}>
            {t('audio.stop')}
          </Button>
        </div>
      ) : (
        <Button variant="outline" icon={<Mic className="size-4" />} onClick={start} loading={state === 'uploading'}>
          {state === 'uploading' ? t('audio.uploading') : t('audio.start')}
        </Button>
      )}
      {msg && <Alert tone={state === 'saved' ? 'success' : 'warning'} title={msg} />}
      <p className="text-xs text-ink-faint">{t('audio.retention', { days: 30 })}</p>
    </div>
  );
}

function VoicePanel() {
  const { t } = useI18n();
  const { settings, trigger } = useEmergency();
  const voice = settings?.voice;
  const v = useVoiceTrigger({ phrase: voice?.enabled ? voice.phrase : null, lang: voice?.language ?? 'en-US', onTrigger: () => trigger('VOICE') });
  const ready = voice?.enabled && voice.phrase;
  return (
    <Card>
      <CardTitle icon={<Mic className="size-4" />}>{t('safeword.title')}</CardTitle>
      <p className="mb-4 text-sm text-ink-soft">{t('safeword.intro')}</p>
      {!v.supported ? (
        <Alert tone="neutral" title={t('voice.unsupported')} />
      ) : !ready ? (
        <Alert tone="info" title={t('voice.enable')}>
          <Link to="/dashboard/settings#voice" className="font-semibold underline">{t('nav.settings')}</Link>
        </Alert>
      ) : (
        <div className="space-y-3">
          <div className={cx('flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold', v.listening ? 'bg-ember-50 text-ember-700 ring-2 ring-ember-500' : 'bg-sand text-ink-soft')} role="status" aria-live="polite">
            {v.listening ? <Mic className="pulse-dot size-4" /> : <MicOff className="size-4" />}
            {v.listening ? t('voice.listening') : t('voice.notListening')}
          </div>
          {v.listening && v.lastHeard && <p className="text-xs text-ink-faint">{t('voice.heard', { text: v.lastHeard.slice(-60) })}</p>}
          {v.error && <Alert tone="danger" title={t('voice.micDenied')} />}
          <Button variant={v.listening ? 'outline' : 'soft'} onClick={v.listening ? v.stop : v.start} icon={v.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}>
            {v.listening ? t('voice.stopListening') : t('voice.listenNow')}
          </Button>
        </div>
      )}
      <p className="mt-4 text-xs leading-relaxed text-ink-faint">{t('voice.limits')}</p>
      <p className="mt-2 text-xs leading-relaxed text-ink-faint">{t('safeword.notInvisible')}</p>
    </Card>
  );
}

export default function Emergency() {
  const { t, formatDate } = useI18n();
  const {
    active, settings, trigger, sending, notice, error, shareLocation, setShareLocation, areaLabel, setAreaLabel, requestResponders, setRequestResponders,
    cancel, resolve, stopLocation,
  } = useEmergency();
  const contacts = useAsync(() => contactService.list());
  const history = useAsync(() => emergencyService.list(), [active?.status]);
  const activeContacts = contacts.data?.filter((c) => c.isActive) ?? [];
  const locationContacts = activeContacts.filter((c) => c.canReceiveLocation);
  const isLive = active && LIVE.includes(active.status);
  const mode = settings?.device.locationSharingMode ?? 'ASK';
  const [confirming, setConfirming] = useState<'cancel' | 'resolve' | null>(null);

  return (
    <div>
      <PageHeader title={t('sos.title')} intro={t('sos.intro')} actions={<ReadAloud text={`${t('sos.intro')} ${t('dashboard.sosHint')}`} />} />
      {error && <Alert tone="danger" className="mb-4" title={error} />}
      {notice && <Alert tone="info" className="mb-4" title={notice} />}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          {isLive && active ? (
            <Card className="border-ember-100">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-semibold">{t('sos.activeTitle')}</h2>
                <EmergencyBadge status={active.status} />
              </div>
              <div className="mb-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-linen p-3 text-sm">
                  <p className="text-ink-faint">{t('common.date')}</p>
                  <p className="font-semibold">{formatDate(active.activatedAt)}</p>
                </div>
                <div className={cx('rounded-xl p-3 text-sm', active.locationShared ? 'bg-plum-50' : 'bg-linen')}>
                  <p className="flex items-center gap-1.5 text-ink-faint">
                    {active.locationShared ? <MapPin className="size-4 text-plum-600" /> : <MapPinOff className="size-4" />}
                    {active.locationShared ? t('sos.locationSharing') : t('sos.locationOff')}
                  </p>
                  {active.locationShared && active.shareExpiresAt && <p className="font-semibold">{t('sos.locationSharingUntil', { time: formatDate(active.shareExpiresAt, { timeStyle: 'short' }) })}</p>}
                  {active.lastLocation?.area && <p className="text-xs text-ink-soft">{t('sos.manualArea', { area: active.lastLocation.area })}</p>}
                  {active.lastLocation?.isApproximate && <p className="text-xs text-ink-faint">{t('sos.approximate')}</p>}
                  {active.lastLocation?.accuracyM != null && <p className="text-xs text-ink-faint">{t('sos.accuracy', { m: active.lastLocation.accuracyM })}</p>}
                </div>
              </div>
              {active.status === 'FAILED' && (
                <Alert tone="danger" className="mb-4" title={t('sos.status.FAILED')}>
                  {t('sos.failedHelp')}
                  <div className="mt-3 flex gap-2">
                    <a href="tel:991" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-ember-600 px-4 font-semibold text-white"><Phone className="size-4" />{t('sos.callPolice')}</a>
                    <a href="tel:907" className="inline-flex h-10 items-center rounded-lg border border-ember-100 bg-white px-4 font-semibold text-ember-700">{t('sos.callAmbulance')}</a>
                  </div>
                  <p className="mt-2 text-xs text-ink-faint">{t('safety.numbersNote')}</p>
                </Alert>
              )}
              {active.notifications.length > 0 && <Timeline ev={active} />}
              {active.isSimulated && <Alert tone="warning" className="mt-4" title={t('sos.simulatedNote')} />}
              <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-faint"><Info className="mt-0.5 size-3.5 shrink-0" />{t('sos.deliveredNote')}</p>

              <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
                {confirming ? (
                  <>
                    <Button variant={confirming === 'resolve' ? 'primary' : 'danger'} onClick={async () => { await (confirming === 'resolve' ? resolve() : cancel()); setConfirming(null); }}>
                      {t('common.confirm')}: {confirming === 'resolve' ? t('sos.imSafe') : t('sos.cancelAlert')}
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirming(null)}>{t('common.back')}</Button>
                  </>
                ) : (
                  <>
                    <Button icon={<CheckCircle2 className="size-4" />} onClick={() => setConfirming('resolve')}>{t('sos.imSafe')}</Button>
                    <Button variant="outline" icon={<XCircle className="size-4" />} onClick={() => setConfirming('cancel')}>{t('sos.cancelAlert')}</Button>
                    {active.locationShared && <Button variant="ghost" icon={<MapPinOff className="size-4" />} onClick={stopLocation}>{t('sos.stopLocation')}</Button>}
                  </>
                )}
              </div>
            </Card>
          ) : (
            <Card className="flex flex-col items-center py-10">
              {activeContacts.length === 0 && contacts.data && (
                <Alert tone="warning" className="mb-6 w-full" title={t('sos.noContactsWarn')}>
                  <Link to="/dashboard/contacts" className="font-semibold underline">{t('dashboard.addContact')}</Link>
                </Alert>
              )}
              <SOSButton onActivate={trigger} holdMs={settings?.device.holdToActivateMs} rapidPress={settings?.device.rapidPressEnabled ?? true} disabled={sending} />
              {(mode !== 'NEVER' || settings?.device.responderAssistEnabled) && (
                <div className="mt-6 w-full max-w-md space-y-3 rounded-2xl bg-linen p-4">
                  {mode !== 'NEVER' && (
                    <Checkbox
                      label={t('sos.shareLocation')}
                      hint={locationContacts.length || requestResponders ? t('sos.locationNote') : t('sos.noLocationContacts')}
                      checked={shareLocation && (locationContacts.length > 0 || requestResponders)}
                      disabled={!locationContacts.length && !requestResponders}
                      onChange={(e) => setShareLocation(e.target.checked)}
                    />
                  )}
                  {shareLocation && (
                    <Input label={t('sos.areaLabel')} hint={t('sos.areaHint')} optional maxLength={120} value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} autoComplete="off" />
                  )}
                  {settings?.device.responderAssistEnabled && (
                    <Checkbox label={t('sos.requestResponders')} hint={t('sos.requestRespondersHint')} checked={requestResponders} onChange={(e) => setRequestResponders(e.target.checked)} />
                  )}
                </div>
              )}
              {active && !isLive && (
                <p className="mt-4 text-sm text-ink-faint">
                  {t('sos.history')}: <EmergencyBadge status={active.status} />
                </p>
              )}
            </Card>
          )}

          {isLive && active && <RespondersPanel ev={active} />}
          {isLive && active && (
            <Card>
              <CardTitle icon={<Mic className="size-4" />}>{t('audio.title')}</CardTitle>
              <AudioRecorder eventId={active.id} allowed={!!settings?.device.audioRecordingAllowed} />
            </Card>
          )}

          <Card>
            <CardTitle icon={<Users className="size-4" />}>{t('sos.history')}</CardTitle>
            {history.data?.length ? (
              <ul className="divide-y divide-line">
                {history.data.slice(0, 8).map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>
                      <span className="font-medium">{formatDate(e.activatedAt)}</span>
                      <span className="text-ink-faint"> · {t(`sos.trigger.${e.trigger}`)}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {e.isSimulated && <Badge tone="rose">{t('common.simulated')}</Badge>}
                      <EmergencyBadge status={e.status} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-faint">{t('dashboard.noActivity')}</p>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <VoicePanel />
          <Card>
            <CardTitle icon={<Zap className="size-4" />}>{t('rapid.title')}</CardTitle>
            <p className="text-sm text-ink-soft">{t('rapid.body')}</p>
            <h3 className="mt-5 flex items-center gap-2 font-sans text-sm font-semibold tracking-normal"><Power className="size-4" /> {t('rapid.hardwareTitle')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('rapid.hardwareBody')}</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              <li className="rounded-xl bg-linen p-3">{t('rapid.android')}</li>
              <li className="rounded-xl bg-linen p-3">{t('rapid.ios')}</li>
              <li className="flex gap-2 rounded-xl bg-linen p-3"><Smartphone className="size-4 shrink-0" />{t('rapid.homescreen')}</li>
            </ul>
          </Card>
          <Card className="bg-ember-50/50">
            <p className="text-sm text-ink-soft">{t('sos.failedHelp')}</p>
            <div className="mt-3 flex gap-2">
              <a href="tel:991" className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ember-600 font-semibold text-white"><Phone className="size-4" />991</a>
              <a href="tel:907" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-ember-100 bg-white font-semibold text-ember-700">907</a>
            </div>
            <p className="mt-2 text-xs text-ink-faint">{t('safety.numbersNote')}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
