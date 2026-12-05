import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError, type AxiosResponse } from 'axios';
import { I18nProvider } from '../i18n';
import { PreferencesProvider } from '../contexts/PreferencesContext';
import {
  _setBackend, deleteDraft, purgeExpired, queueSubmission, readDraft, sendQueued, writeDraft, type DraftState, type KV,
} from '../utils/reportDrafts';

const memKV = () => {
  const m = new Map<string, unknown>();
  const kv: KV & { m: Map<string, unknown> } = {
    m,
    get: async <T,>(k: string) => m.get(k) as T | undefined,
    put: async (k, v) => { m.set(k, v); },
    del: async (k) => { m.delete(k); },
    keys: async () => [...m.keys()],
  };
  return kv;
};
const networkError = () => new AxiosError('Network Error', 'ERR_NETWORK');
const httpError = (status: number, message = 'Rejected') =>
  new AxiosError(message, 'ERR_BAD_RESPONSE', undefined, undefined, { status, data: { error: { message, code: 'X' } } } as AxiosResponse);

type F = { category: string; description: string };
const draftState = (fields: F): DraftState<F, unknown> => ({ status: 'draft', fields, step: 1, result: null, attempted: false, editable: false, error: null, updatedAt: 0 });

let store: ReturnType<typeof memKV>;
beforeEach(() => { store = memKV(); _setBackend(store); });

describe('encrypted drafts', () => {
  it('stores ciphertext only (no readable report text) and reads it back', async () => {
    await writeDraft('public', draftState({ category: 'HARASSMENT', description: 'very private words' }), null);
    const raw = store.m.get('draft:public') as { ct: ArrayBuffer };
    expect(new TextDecoder().decode(raw.ct)).not.toContain('very private');
    expect(JSON.stringify([...store.m.keys()])).not.toContain('private');
    const key = store.m.get('key') as CryptoKey;
    expect(key.extractable).toBe(false);
    expect((await readDraft<F, unknown>('public'))?.fields?.description).toBe('very private words');
  });

  it('keeps drafts per owner', async () => {
    await writeDraft('u:a', draftState({ category: 'OTHER', description: 'A' }), null);
    expect(await readDraft('u:b')).toBeNull();
  });

  it('purges expired drafts', async () => {
    await writeDraft('public', draftState({ category: 'OTHER', description: 'x' }), null);
    (store.m.get('draft:public') as { expiresAt: number }).expiresAt = Date.now() - 1;
    await purgeExpired();
    expect(store.m.has('draft:public')).toBe(false);
  });

  it('a plain draft is NEVER sent', async () => {
    await writeDraft('public', draftState({ category: 'OTHER', description: 'x' }), null);
    const send = vi.fn();
    await sendQueued('public', send);
    expect(send).not.toHaveBeenCalled();
    expect((await readDraft('public'))?.status).toBe('draft');
  });
});

describe('offline queue and duplicate prevention', () => {
  it('security audit F3: the idempotency key is stored only inside the ciphertext', async () => {
    await queueSubmission('public', { category: 'OTHER', description: 'x' });
    const key = (await readDraft('public'))!.idemKey!;
    expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const raw = store.m.get('draft:public') as Record<string, unknown>;
    const plainParts = Object.entries(raw).filter(([k]) => k !== 'ct' && k !== 'iv');
    expect(JSON.stringify(plainParts)).not.toContain(key);
    expect(new TextDecoder().decode(raw.ct as ArrayBuffer)).not.toContain(key);
  });

  it('offline → waiting to sync; the retry re-uses the SAME key; success removes the content', async () => {
    await queueSubmission('public', { category: 'DIGITAL_VIOLENCE', description: 'secret' });
    const keys: string[] = [];
    const send = vi.fn(async (_f: F, k: string) => {
      keys.push(k);
      if (keys.length === 1) throw networkError();
      return { referenceCode: 'SH-AAAA-BBBB', accessKey: 'k' };
    });
    const first = await sendQueued('public', send);
    expect(first?.status).toBe('queued');
    expect(first?.attempted).toBe(true);
    const second = await sendQueued('public', send);
    expect(second?.status).toBe('submitted');
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const after = await readDraft<F, { referenceCode: string }>('public');
    expect(after?.fields).toBeNull(); // report text no longer on the device
    expect(after?.result?.referenceCode).toBe('SH-AAAA-BBBB');
  });

  it('double submit / two simultaneous sends → one request', async () => {
    await queueSubmission('public', { category: 'OTHER', description: 'x' });
    await queueSubmission('public', { category: 'OTHER', description: 'x' }); // double click keeps the key
    let resolve!: (v: unknown) => void;
    const send = vi.fn(() => new Promise((r) => { resolve = r; }));
    const a = sendQueued('public', send);
    const b = sendQueued('public', send);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    resolve({ referenceCode: 'SH-1' });
    await Promise.all([a, b]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('server rejection (400) → failed and editable, key discarded (nothing was created)', async () => {
    await queueSubmission('public', { category: 'OTHER', description: 'x' });
    const d = await sendQueued('public', vi.fn().mockRejectedValue(httpError(400, 'Invalid')));
    expect(d).toMatchObject({ status: 'failed', editable: true, error: 'Invalid', idemKey: null });
  });

  it('server error (500) → failed, retryable with the same key', async () => {
    await queueSubmission('public', { category: 'OTHER', description: 'x' });
    const before = (await readDraft('public'))!.idemKey;
    const d = await sendQueued('public', vi.fn().mockRejectedValue(httpError(500)));
    expect(d).toMatchObject({ status: 'failed', editable: false });
    expect(d?.idemKey).toBe(before);
  });

  it('works without IndexedDB (in memory only)', async () => {
    _setBackend(null);
    await queueSubmission('public', { category: 'OTHER', description: 'x' });
    expect((await sendQueued('public', vi.fn().mockResolvedValue({ ok: 1 })))?.status).toBe('submitted');
    await deleteDraft('public');
  });
});

// ---------------- the real form ----------------
const create = vi.fn();
vi.mock('../services', async (orig) => {
  const real = await orig<typeof import('../services')>();
  return { ...real, publicReportService: { ...real.publicReportService, create: (...a: unknown[]) => create(...a) } };
});
import { PublicReport } from '../pages/public/PublicReport';

const setOnline = (v: boolean) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
  window.dispatchEvent(new Event(v ? 'online' : 'offline'));
};

describe('public report form with offline drafts', () => {
  afterEach(() => { setOnline(true); create.mockReset(); });

  const renderForm = () =>
    render(
      <MemoryRouter>
        <I18nProvider><PreferencesProvider><PublicReport /></PreferencesProvider></I18nProvider>
      </MemoryRouter>,
    );
  const fill = async () => {
    fireEvent.click(await screen.findByRole('radio', { name: 'Digital violence' }));
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'Fictional test' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /I understand/i }));
  };

  it('offline submit waits (never claims submitted), then sends exactly once when back online', async () => {
    create.mockResolvedValue({ referenceCode: 'SH-TEST-CODE', accessKey: 'access-key-1', status: 'RECEIVED', createdAt: '' });
    setOnline(false);
    renderForm();
    await fill();
    fireEvent.click(screen.getByRole('button', { name: /Submit/ }));
    expect(await screen.findByText('Waiting to sync')).toBeInTheDocument();
    expect(screen.getByText(/has NOT been submitted yet/)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    await act(async () => setOnline(true));
    expect(await screen.findByText('SH-TEST-CODE')).toBeInTheDocument();
    expect(create).toHaveBeenCalledTimes(1);
    const [body, key] = create.mock.calls[0];
    expect(body).toMatchObject({ category: 'DIGITAL_VIOLENCE', anonymous: true, consent: true });
    expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);

    fireEvent.click(screen.getByRole('button', { name: /Done — remove/ }));
    expect(await screen.findByText('Removed from this device.')).toBeInTheDocument();
    await waitFor(() => expect(store.m.has('draft:public')).toBe(false));
  });

  it('saving a draft never sends it; it can be resumed later', async () => {
    const first = renderForm();
    await fill();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft on this device' }));
    expect(await screen.findByText(/Draft saved on this device/)).toBeInTheDocument();
    first.unmount();

    renderForm();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue it' }));
    expect(screen.getByLabelText(/^Description/)).toHaveValue('Fictional test');
    expect(screen.getByRole('checkbox', { name: /I understand/i })).not.toBeChecked(); // consent is asked again
    expect(create).not.toHaveBeenCalled();
  });
});
