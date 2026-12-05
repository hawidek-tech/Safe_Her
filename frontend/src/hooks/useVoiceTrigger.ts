import { useCallback, useEffect, useRef, useState } from 'react';
import { getRecognitionCtor, type SpeechRecognitionLike } from './useSpeech';

export const normalizePhrase = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?;:"'።፣፤]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** True when every word of the phrase appears, in order, in the transcript. */
export function matchesPhrase(transcript: string, phrase: string) {
  const t = normalizePhrase(transcript);
  const p = normalizePhrase(phrase);
  if (!p) return false;
  const words = p.split(' ');
  // One-word SafeWord: must be heard as a whole word, never as part of another word.
  if (words.length === 1) return t.split(' ').includes(p);
  if (t.includes(p)) return true;
  let idx = 0;
  for (const w of t.split(' ')) if (w === words[idx]) idx++;
  return idx === words.length;
}

/**
 * Foreground-only voice trigger using the browser's speech recognition.
 * - Starts ONLY on an explicit user action; a visible indicator must be shown while `listening`.
 * - Does not record or store audio; only transcripts are compared locally to the phrase.
 * - Browsers stop recognition when the tab is hidden or the screen locks; we do not pretend otherwise.
 */
export function useVoiceTrigger(opts: { phrase: string | null; lang: string; onTrigger: () => void }) {
  const Ctor = getRecognitionCtor();
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const wanted = useRef(false);
  const fired = useRef(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const stop = useCallback(() => {
    wanted.current = false;
    rec.current?.abort();
    rec.current = null;
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!Ctor || !optsRef.current.phrase) return;
    setError(null);
    fired.current = false;
    wanted.current = true;
    const r = new Ctor();
    r.lang = optsRef.current.lang;
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        setLastHeard(text);
        if (!fired.current && optsRef.current.phrase && matchesPhrase(text, optsRef.current.phrase)) {
          fired.current = true;
          wanted.current = false;
          r.abort();
          setListening(false);
          optsRef.current.onTrigger();
        }
      }
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wanted.current = false;
        setError('mic-denied');
      }
    };
    // Browsers end continuous sessions periodically; restart while the user still wants it.
    r.onend = () => {
      if (wanted.current && document.visibilityState === 'visible') {
        try {
          r.start();
          return;
        } catch {
          /* fallthrough */
        }
      }
      setListening(false);
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [Ctor]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && wanted.current) stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      stop();
    };
  }, [stop]);

  return { supported: !!Ctor, listening, lastHeard, error, start, stop };
}
