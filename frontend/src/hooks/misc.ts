import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { toApiError, type ApiErrorShape } from '../services/api';
import type { LocationPayload } from '../services';

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export type GeoResult = { ok: true; location: LocationPayload } | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' };

/** Requests the current position only when called (never on page load). */
export function getLocationOnce(timeoutMs = 8000): Promise<GeoResult> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve({ ok: false, reason: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          ok: true,
          location: {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracyM: Math.round(p.coords.accuracy),
            source: p.coords.accuracy < 100 ? 'GPS' : 'NETWORK',
            capturedAt: new Date(p.timestamp).toISOString(),
          },
        }),
      (err) => resolve({ ok: false, reason: err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
    );
  });
}

/** Generic async loader with error capture. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiErrorShape | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fnRef.current());
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, setData, error, loading, reload };
}

let socket: Socket | null = null;
/** Subscribes to realtime events while the component is mounted. Falls back silently if sockets fail. */
export function useRealtime(handlers: Record<string, (payload: never) => void>) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    socket ??= io({ path: '/socket.io', withCredentials: true, transports: ['websocket', 'polling'] });
    if (!socket.connected) socket.connect();
    const entries = Object.keys(ref.current).map((evt) => {
      const fn = (p: unknown) => ref.current[evt]?.(p as never);
      socket!.on(evt, fn);
      return [evt, fn] as const;
    });
    return () => entries.forEach(([evt, fn]) => socket?.off(evt, fn));
  }, []);
}
export const disconnectRealtime = () => {
  socket?.disconnect();
  socket = null;
};

/** Quick exit: replace history entry and leave for a neutral site. */
export function quickExit() {
  try {
    sessionStorage.clear();
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
  window.location.replace('https://www.google.com/search?q=weather');
}

/** Press Escape twice within 1s to quick-exit. */
export function useQuickExitShortcut() {
  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const now = Date.now();
      if (now - last < 1000) quickExit();
      last = now;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
