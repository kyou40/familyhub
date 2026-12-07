import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing } from 'lucide-react';
import { useMembers } from '@/features/family/api';
import { currentPosition } from '@/features/location/api';
import { alarmAudio } from './alarmAudio';
import { markFind, reportLocation, type DeviceFind } from './api';

type Sent = 'sending' | 'sent' | 'failed';

/** A loud two-tone alarm with Web Audio, until stopped. Returns a stop function. */
function startAlarm(ctx: AudioContext): () => void {
  const gain = ctx.createGain();
  gain.gain.value = 0.9;
  gain.connect(ctx.destination);
  let stopped = false;
  let osc: OscillatorNode | null = null;
  const beep = (high: boolean) => {
    if (stopped) return;
    osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = high ? 1320 : 880;
    osc.connect(gain);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  };
  let high = false;
  beep(high);
  const id = window.setInterval(() => {
    high = !high;
    beep(high);
  }, 450);
  return () => {
    stopped = true;
    window.clearInterval(id);
    try {
      osc?.stop();
    } catch {
      // already stopped
    }
    gain.disconnect();
  };
}

/**
 * DEC-29: a family member is looking for this device. It rings loudly and vibrates
 * until stopped, and sends back where it is (the browser may ask for location first).
 */
export default function RingOverlay({
  find,
  endpoint,
  meId,
  onStop,
}: {
  find: DeviceFind;
  endpoint: string;
  meId: string;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const members = useMembers();
  const ctx = useRef<AudioContext | null>(null);
  const stopAlarm = useRef<(() => void) | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [sent, setSent] = useState<Sent>('sending');
  const asker =
    find.requested_by === meId
      ? t('find.ring.you')
      : (members.data?.find((m) => m.user_id === find.requested_by)?.display_name ?? t('common.formerMember'));

  const ring = async () => {
    // DEC-63: the shared output, already unlocked if anyone tapped the app since it opened.
    ctx.current ??= alarmAudio();
    try {
      await ctx.current.resume();
    } catch {
      // handled below
    }
    if (ctx.current.state !== 'running') {
      // Browsers only play sound after a tap: the first tap on the screen starts it.
      setBlocked(true);
      return;
    }
    setBlocked(false);
    stopAlarm.current ??= startAlarm(ctx.current);
  };

  useEffect(() => {
    void ring();
    const buzz = window.setInterval(() => navigator.vibrate?.([600, 200, 600]), 1600);
    void markFind(endpoint, false).catch(() => undefined);
    void currentPosition()
      .then((pos) => reportLocation(endpoint, pos))
      .then(() => setSent('sent'))
      .catch(() => setSent('failed'));
    return () => {
      window.clearInterval(buzz);
      navigator.vibrate?.(0);
      stopAlarm.current?.();
      stopAlarm.current = null;
    };
    // Runs once per find.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find.id]);

  const stop = () => {
    stopAlarm.current?.();
    stopAlarm.current = null;
    navigator.vibrate?.(0);
    void markFind(endpoint, true).catch(() => undefined);
    onStop();
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ring-title"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-rose-600 p-6 text-center text-white"
      onPointerDown={() => blocked && void ring()}
    >
      <BellRing className="h-20 w-20 animate-bounce" aria-hidden />
      <h1 id="ring-title" className="text-2xl font-semibold">
        {t('find.ring.title', { name: asker })}
      </h1>
      {blocked ? <p className="text-lg font-semibold">{t('find.ring.tapToRing')}</p> : null}
      <p role="status">{t(`find.ring.location.${sent}`, { name: asker })}</p>
      <button
        type="button"
        onClick={stop}
        className="min-h-[3.5rem] min-w-[12rem] rounded-full bg-white px-8 text-xl font-semibold text-rose-700 shadow-lg"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the one thing to do on this screen
        autoFocus
      >
        {t('find.ring.stop')}
      </button>
    </div>
  );
}
