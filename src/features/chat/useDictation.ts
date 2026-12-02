import { useCallback, useEffect, useRef, useState } from 'react';

// Voice to text (DEC-21) with the browser's own speech recognition: no server and no
// key. Chrome and Edge send the audio to their speech service; Safari may run it on
// the device. Browsers without it (Firefox) simply do not show the microphone button.

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const dictationSupported = () => ctor() !== null;

/** Joins what was typed with what was said, with one space between. */
export function joinDictation(base: string, spoken: string): string {
  const said = spoken.trim();
  if (!said) return base;
  return base && !/\s$/.test(base) ? `${base} ${said}` : `${base}${said}`;
}

export type DictationError = 'not-allowed' | 'no-speech' | 'other';

export function useDictation({
  getText,
  setText,
  onError,
  lang,
}: {
  getText: () => string;
  setText: (text: string) => void;
  onError: (e: DictationError) => void;
  lang?: string;
}) {
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = ctor();
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = lang ?? navigator.language ?? 'en-MY';
    r.continuous = true;
    r.interimResults = true;
    const base = getText();
    let finals = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) finals = joinDictation(finals, res[0].transcript);
        else interim = joinDictation(interim, res[0].transcript);
      }
      setText(joinDictation(base, joinDictation(finals, interim)));
    };
    r.onerror = (e) => {
      if (e.error === 'aborted') return;
      onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'not-allowed' : e.error === 'no-speech' ? 'no-speech' : 'other');
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
    };
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      rec.current = null;
      setListening(false);
      onError('other');
    }
  }, [getText, setText, onError, lang]);

  useEffect(() => () => rec.current?.abort(), []);

  return { listening, start, stop };
}
