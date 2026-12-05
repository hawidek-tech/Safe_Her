import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cancelWindowFor } from '../utils/safeword';
import { useNavigate } from 'react-router-dom';
import { Phone, Siren, WifiOff } from 'lucide-react';
import { emergencyService, settingsService, type LocationPayload } from '../services';
import { toApiError } from '../services/api';
import { getLocationOnce, useRealtime } from '../hooks/misc';
import { useI18n } from '../i18n';
import { usePrefs } from './PreferencesContext';
import { Alert, Button, Modal } from '../components/ui';
import type { EmergencyEvent, Settings, Trigger } from '../types';

const TERMINAL = ['CANCELLED', 'RESOLVED'];

interface EmergencyCtx {
  settings: Settings | null;
  setSettings: (s: Settings) => void;
  active: EmergencyEvent | null;
  refresh: () => Promise<void>;
  shareLocation: boolean;
  setShareLocation: (v: boolean) => void;
  areaLabel: string;
  setAreaLabel: (v: string) => void;
  requestResponders: boolean;
  setRequestResponders: (v: boolean) => void;
  trigger: (t: Trigger) => void;
  sending: boolean;
  notice: string | null;
  error: string | null;
  cancel: () => Promise<void>;
  resolve: () => Promise<void>;
  stopLocation: () => Promise<void>;
}

const Ctx = createContext<EmergencyCtx | null>(null);

export function EmergencyProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { update: updatePrefs } = usePrefs();
  const [settings, setSettingsState] = useState<Settings | null>(null);
  const [active, setActive] = useState<EmergencyEvent | null>(null);
  const [shareLocation, setShareLocation] = useState(false);
  const [areaLabel, setAreaLabel] = useState('');
  const [requestResponders, setRequestResponders] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [pendingTrigger, setPendingTrigger] = useState<Trigger | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offlineHelp, setOfflineHelp] = useState(false);
  const geoPromise = useRef<Promise<Awaited<ReturnType<typeof getLocationOnce>>> | null>(null);
  const watchId = useRef<number | null>(null);
  const areaRef = useRef('');
  useEffect(() => {
    areaRef.current = areaLabel;
  }, [areaLabel]);
  const lastSent = useRef(0);

  const setSettings = useCallback(
    (s: Settings) => {
      setSettingsState(s);
      // Sync server-side accessibility preferences to the device.
      updatePrefs({ highContrast: s.device.highContrast, textScale: s.device.textScale, reducedMotion: s.device.reducedMotion, readAloud: s.device.readAloud });
    },
    [updatePrefs],
  );

  const refresh = useCallback(async () => {
    try {
      const ev = await emergencyService.active();
      setActive(ev);
    } catch {
      /* keep last known state */
    }
  }, []);

  useEffect(() => {
    settingsService
      .get()
      .then((s) => {
        setSettings(s);
        setShareLocation(s.device.locationSharingMode === 'ALWAYS');
        setRequestResponders(s.device.responderAssistEnabled);
      })
      .catch(() => undefined);
    refresh();
    // Load once per survivor session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime status updates, with polling as a fallback while an alert is live.
  useRealtime({
    'emergency:update': ((p: { id: string }) => {
      if (active && p.id === active.id) emergencyService.get(p.id).then(setActive).catch(() => undefined);
    }) as never,
  });
  useEffect(() => {
    if (!active || TERMINAL.includes(active.status)) return;
    const id = setInterval(() => emergencyService.get(active.id).then(setActive).catch(() => undefined), 4000);
    return () => clearInterval(id);
  }, [active]);

  // Keep sending location updates while sharing is on and the page is open (max every 30s).
  useEffect(() => {
    const live = active && active.locationShared && !TERMINAL.includes(active.status);
    if (!live || !('geolocation' in navigator)) {
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      return;
    }
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        if (Date.now() - lastSent.current < 30_000) return;
        lastSent.current = Date.now();
        emergencyService
          .addLocation(active.id, {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracyM: Math.round(p.coords.accuracy),
            source: p.coords.accuracy < 100 ? 'GPS' : 'NETWORK',
            capturedAt: new Date(p.timestamp).toISOString(),
            // Keep the area the survivor described on every update, so it is never lost.
            ...(areaRef.current.trim() ? { areaLabel: areaRef.current.trim() } : {}),
          })
          .catch(() => undefined);
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 20_000 },
    );
    return () => {
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [active]);

  const send = useCallback(
    async (trig: Trigger) => {
      setSending(true);
      setError(null);
      let location: LocationPayload | undefined;
      // Never block the alert on GPS: wait at most 4s, then send and attach location later.
      if (shareLocation && geoPromise.current) {
        const geo = await Promise.race([geoPromise.current, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
        if (geo?.ok) location = geo.location;
        else if (geo && !geo.ok) setNotice(geo.reason === 'denied' ? t('sos.geoDenied') : t('sos.geoUnavailable'));
      }
      // A typed area is location information too, so it is only sent when sharing is on.
      if (shareLocation && areaLabel.trim()) location = { ...(location ?? {}), areaLabel: areaLabel.trim(), ...(location ? {} : { source: 'MANUAL' as const }) };
      try {
        const res = await emergencyService.activate({
          trigger: trig,
          shareLocation,
          location,
          requestResponders: requestResponders && !!settings?.device.responderAssistEnabled,
        });
        setActive(res.event);
        if (res.duplicate) setNotice(t('sos.duplicate'));
        if (shareLocation && !location && geoPromise.current && res.event.locationShared) {
          geoPromise.current.then((g) => g.ok && emergencyService.addLocation(res.event.id, g.location).catch(() => undefined));
        }
      } catch (e) {
        const err = toApiError(e);
        if (err.code === 'NETWORK') setOfflineHelp(true);
        else setError(err.message);
      } finally {
        setSending(false);
        geoPromise.current = null;
      }
    },
    [shareLocation, areaLabel, requestResponders, settings, t],
  );

  const trigger = useCallback(
    (trig: Trigger) => {
      setNotice(null);
      nav('/dashboard/emergency');
      if (!navigator.onLine) {
        setOfflineHelp(true);
        return;
      }
      if (shareLocation) geoPromise.current = getLocationOnce(8000);
      const wait = cancelWindowFor(trig, settings?.device.cancelWindowSeconds);
      if (wait <= 0) {
        send(trig);
        return;
      }
      setPendingTrigger(trig);
      setCountdown(wait);
    },
    [nav, send, settings, shareLocation],
  );

  useEffect(() => {
    if (countdown == null) return;
    if (countdown <= 0) {
      const trig = pendingTrigger ?? 'BUTTON';
      setCountdown(null);
      setPendingTrigger(null);
      send(trig);
      return;
    }
    const id = setTimeout(() => setCountdown((c) => (c == null ? null : c - 1)), 1000);
    return () => clearTimeout(id);
  }, [countdown, pendingTrigger, send]);

  const abortCountdown = () => {
    setCountdown(null);
    setPendingTrigger(null);
    geoPromise.current = null;
  };

  const act = (fn: (id: string) => Promise<EmergencyEvent>) => async () => {
    if (!active) return;
    try {
      setActive(await fn(active.id));
    } catch (e) {
      setError(toApiError(e).message);
    }
  };

  const value = useMemo<EmergencyCtx>(
    () => ({
      settings,
      setSettings,
      active,
      refresh,
      shareLocation,
      setShareLocation,
      areaLabel,
      setAreaLabel,
      requestResponders,
      setRequestResponders,
      trigger,
      sending,
      notice,
      error,
      cancel: act(emergencyService.cancel),
      resolve: act(emergencyService.resolve),
      stopLocation: act(emergencyService.stopLocation),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, active, shareLocation, areaLabel, requestResponders, trigger, sending, notice, error, refresh, setSettings],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <Modal open={countdown != null} onClose={abortCountdown} title={t('sos.activeTitle')}>
        <div className="flex flex-col items-center py-4 text-center" role="alert">
          <span className="grid size-20 place-items-center rounded-full bg-ember-50 text-ember-600">
            <Siren className="size-9" />
          </span>
          <p className="mt-4 font-display text-5xl font-semibold text-ember-700" aria-live="assertive">
            {countdown}
          </p>
          <p className="mt-2 text-ink-soft">{t('sos.countdown', { seconds: countdown ?? 0 })}</p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row">
            <Button size="lg" variant="outline" block onClick={abortCountdown}>
              {t('sos.cancelSend')}
            </Button>
            <Button
              size="lg"
              variant="danger"
              block
              onClick={() => {
                const trig = pendingTrigger ?? 'BUTTON';
                setCountdown(null);
                setPendingTrigger(null);
                send(trig);
              }}
            >
              {t('common.send')}
            </Button>
          </div>
        </div>
      </Modal>
      <Modal open={offlineHelp} onClose={() => setOfflineHelp(false)} title={t('common.offline')}>
        <div className="space-y-4">
          <Alert tone="danger" title={t('offlineBanner')} />
          <p className="flex items-center gap-2 text-ink-soft">
            <WifiOff className="size-5" /> {t('sos.failedHelp')}
          </p>
          <div className="flex gap-2">
            <a href="tel:991" className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ember-600 font-semibold text-white">
              <Phone className="size-4" /> {t('sos.callPolice')}
            </a>
            <a href="tel:907" className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-line font-semibold">
              {t('sos.callAmbulance')}
            </a>
          </div>
          <p className="text-xs text-ink-faint">{t('safety.numbersNote')}</p>
        </div>
      </Modal>
    </Ctx.Provider>
  );
}

export function useEmergency() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useEmergency must be used inside EmergencyProvider');
  return c;
}
