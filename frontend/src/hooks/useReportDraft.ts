import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteDraft, draftsPersistent, purgeExpired, queueSubmission, readDraft, sendQueued, writeDraft, type DraftState } from '../utils/reportDrafts';
import { useOnline } from './misc';

/**
 * Report draft + offline queue for one form.
 * - `save` stores an encrypted draft (never sent).
 * - `submit` is the user's confirmation: queue it, and send now if online.
 * - Queued submissions are sent automatically only when the page opens or the connection comes back.
 */
export function useReportDraft<F, R>(owner: string, send: (fields: F, idempotencyKey: string) => Promise<R>) {
  const [state, setState] = useState<DraftState<F, R> | null>(null);
  const [ready, setReady] = useState(false);
  const online = useOnline();
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; }, [send]);

  const refresh = useCallback(async () => {
    const d = await readDraft<F, R>(owner);
    setState(d);
    return d;
  }, [owner]);

  const sendNow = useCallback(async () => {
    setState((s) => (s ? { ...s, status: 'sending', error: null } : s));
    await sendQueued<F, R>(owner, (f, k) => sendRef.current(f, k));
    return refresh();
  }, [owner, refresh]);

  useEffect(() => {
    let alive = true;
    purgeExpired().catch(() => undefined).then(() => readDraft<F, R>(owner)).then((d) => {
      if (!alive) return;
      setState(d);
      setReady(true);
    });
    return () => { alive = false; };
  }, [owner]);

  // Auto-send ONLY confirmed submissions, on load and when the connection returns.
  const wasOnline = useRef<boolean | null>(null);
  useEffect(() => {
    if (!ready) return;
    const cameBack = online && wasOnline.current !== true;
    wasOnline.current = online;
    if (cameBack && (state?.status === 'queued' || state?.status === 'sending')) void sendNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- trigger on connectivity/ready only, not on every status change
  }, [online, ready]);

  return {
    ready,
    persistent: draftsPersistent(),
    state,
    save: async (fields: F, step = 0) => {
      await writeDraft<F, R>(owner, { status: 'draft', fields, step, result: null, attempted: false, editable: false, error: null, updatedAt: 0 }, null);
      return refresh();
    },
    submit: async (fields: F) => {
      await queueSubmission<F, R>(owner, fields);
      const d = await refresh();
      return navigator.onLine ? sendNow() : d;
    },
    sendNow,
    /** A definitively rejected submission goes back to an editable draft (a new key is made on the next submit). */
    edit: async () => {
      if (state?.fields) await writeDraft<F, R>(owner, { ...state, status: 'draft', attempted: false, editable: false, error: null }, null);
      return refresh();
    },
    remove: async () => {
      await deleteDraft(owner);
      setState(null);
    },
  };
}
