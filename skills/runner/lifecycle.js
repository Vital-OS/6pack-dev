import { attachRestSignals } from './signals.js';

// Visibility is also emitted by Android WebView. Time keeps running until an explicit pause.
export function attachRunnerLifecycle(runner, doc = globalThis.document, nav = globalThis.navigator) {
  let lock = null, disposed = false;
  const detachSignals = attachRestSignals(runner, doc);
  const acquire = async () => {
    if (disposed || doc?.visibilityState === 'hidden' || runner.phase === 'done' || lock || !nav?.wakeLock) return;
    try {
      const acquired = await nav.wakeLock.request('screen');
      if (disposed || doc?.visibilityState === 'hidden') await acquired.release();
      else { lock = acquired; acquired.addEventListener?.('release', () => { if (lock === acquired) lock = null; }); }
    } catch { /* Screen lock prevention is optional; the runner remains usable. */ }
  };
  const release = () => { const held = lock; lock = null; held?.release().catch(() => {}); };
  const hidden = () => release();
  const visibility = () => { if (doc.visibilityState === 'hidden') hidden(); else acquire(); };
  doc?.addEventListener('visibilitychange', visibility);
  doc?.defaultView?.addEventListener('pagehide', hidden);
  acquire();
  return () => {
    disposed = true; detachSignals(); release();
    doc?.removeEventListener('visibilitychange', visibility);
    doc?.defaultView?.removeEventListener('pagehide', hidden);
  };
}
