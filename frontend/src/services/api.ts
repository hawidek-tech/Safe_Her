import axios, { AxiosError } from 'axios';

/**
 * Axios client. Session = httpOnly cookie (never readable by JS).
 * CSRF = double-submit: we echo the non-httpOnly `sh_csrf` cookie in a header.
 * Always same-origin `/api`: in production the frontend host forwards it to the backend (frontend/vercel.json).
 * Calling the backend's own domain instead would make both cookies cross-site, and sign-in and CSRF would fail.
 */
export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 20_000 });

function readCookie(name: string) {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${name}=`))
    ?.split('=')[1];
}

let csrfPromise: Promise<void> | null = null;
export async function ensureCsrf() {
  if (readCookie('sh_csrf')) return;
  csrfPromise ??= api.get('/auth/csrf').then(() => undefined).finally(() => (csrfPromise = null));
  await csrfPromise;
}

api.interceptors.request.use(async (config) => {
  const method = (config.method ?? 'get').toLowerCase();
  if (!['get', 'head', 'options'].includes(method)) {
    await ensureCsrf();
    const token = readCookie('sh_csrf');
    if (token) config.headers.set('x-csrf-token', token);
  }
  return config;
});

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<{ error?: { code?: string } }>) => {
    const cfg = error.config as (typeof error.config & { _retried?: boolean }) | undefined;
    // A stale CSRF cookie: fetch a fresh one and retry once.
    if (error.response?.status === 403 && error.response.data?.error?.code === 'CSRF' && cfg && !cfg._retried) {
      cfg._retried = true;
      document.cookie = 'sh_csrf=; Max-Age=0; path=/';
      await ensureCsrf();
      return api.request(cfg);
    }
    if (error.response?.status === 401 && !cfg?.url?.startsWith('/auth/')) onUnauthorized?.();
    return Promise.reject(error);
  },
);

export interface ApiErrorShape {
  message: string;
  code?: string;
  status?: number;
  details?: { path: string; message: string }[];
}

export function toApiError(e: unknown): ApiErrorShape {
  if (axios.isAxiosError(e)) {
    const data = e.response?.data as { error?: { message: string; code: string; details?: ApiErrorShape['details'] } } | undefined;
    if (data?.error) return { ...data.error, status: e.response?.status };
    if (!e.response) return { message: 'NETWORK', code: 'NETWORK' };
  }
  return { message: 'UNKNOWN', code: 'UNKNOWN' };
}

/** Unwraps the `{ success, data }` envelope. */
export async function get<T>(url: string, params?: object): Promise<T> {
  return (await api.get(url, { params })).data.data as T;
}
export async function post<T>(url: string, body?: unknown): Promise<T> {
  return (await api.post(url, body)).data.data as T;
}
export async function patch<T>(url: string, body?: unknown): Promise<T> {
  return (await api.patch(url, body)).data.data as T;
}
export async function del<T>(url: string): Promise<T> {
  return (await api.delete(url)).data.data as T;
}

/**
 * Human-readable message for an API error: the specific validation messages from the server
 * when present (instead of the generic "Some fields need attention"), otherwise its message.
 */
export function apiErrorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const err = toApiError(e);
  if (err.details?.length) return err.details.map((d) => d.message).join(' ');
  if (err.code === 'NETWORK' || err.code === 'UNKNOWN') return fallback;
  return err.message;
}

/** Validation message for one field from a server error, if any. */
export function fieldError(e: unknown, path: string): string | undefined {
  return toApiError(e).details?.find((d) => d.path === path)?.message;
}
