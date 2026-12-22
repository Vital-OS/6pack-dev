import { syncNativeRestAlarm } from '../../nativeReminders.js';

// The clock is independent of audio. Native notifications can ring while the WebView sleeps.
export function attachRestSignals(runner, doc = globalThis.document) {
  const win = doc?.defaultView || globalThis;
  let context = null, disposed = false, nativeScheduled = false, revision = 0;
  const previous = runner.onRestEnd;
  const prime = () => {
    try {
      const Audio = win.AudioContext || win.webkitAudioContext;
      if (!context && Audio) context = new Audio();
      context?.resume()?.catch(() => {});
    } catch { /* Missing audio support never stops the timer. */ }
  };
  const beep = () => {
    if (!context || disposed) return;
    const play = () => {
      if (disposed || context.state !== 'running') return;
      const oscillator = context.createOscillator(), gain = context.createGain();
      const start = context.currentTime;
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.01);
      gain.gain.linearRampToValueAtTime(0.0001, start + 0.35);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(start); oscillator.stop(start + 0.36);
    };
    if (context.state === 'running') play();
    else context.resume()?.then(play).catch(() => {});
  };
  runner.onRestEnd = () => { previous?.(); if (!nativeScheduled) beep(); };
  const cancel = () => {
    revision++; nativeScheduled = false;
    syncNativeRestAlarm().catch(() => {});
  };
  const hidden = () => {
    runner.tick(); runner.persist();
    if (runner.phase !== 'rest' || runner.paused || runner.left <= 0) return;
    const token = ++revision;
    syncNativeRestAlarm(Date.now() + runner.left).then(scheduled => {
      if (!disposed && token === revision) nativeScheduled = scheduled;
    }).catch(() => {});
  };
  const visible = () => { runner.tick(); cancel(); };
  const visibility = () => {
    if (doc.visibilityState === 'hidden') hidden();
    else visible();
  };
  doc?.addEventListener('pointerdown', prime, true);
  doc?.addEventListener('keydown', prime, true);
  doc?.addEventListener('visibilitychange', visibility);
  doc?.defaultView?.addEventListener('pagehide', hidden);
  doc?.defaultView?.addEventListener('pageshow', visible);
  return () => {
    disposed = true; cancel(); runner.onRestEnd = previous;
    doc?.removeEventListener('pointerdown', prime, true);
    doc?.removeEventListener('keydown', prime, true);
    doc?.removeEventListener('visibilitychange', visibility);
    doc?.defaultView?.removeEventListener('pagehide', hidden);
    doc?.defaultView?.removeEventListener('pageshow', visible);
    context?.close()?.catch(() => {});
  };
}
