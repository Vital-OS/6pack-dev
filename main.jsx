import { watchStandaloneSixpackPush } from './sixpackCloud.js';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { SixPackEmbed } from './embed.jsx';
import { SkillsEmbed } from './skills/embed.jsx';
import { subscribeSync, signInGoogle, signOutUser, submitWorkout, loadProgram, saveProgram, enableSixpackPush } from './sixpackCloud.js';
import './styles.css';
import { loginEmail } from './photoAuth.js';
import { isNativeApp, nativeReminderDelivery, watchNativeResume } from './nativeReminders.js';
import { initAnalytics, isStandaloneLandingHash, trackAppOpened } from './analytics/posthog.js';

// Android im Browser erkennen (nicht in der nativen App) → APK-Download anbieten
const isAndroidWeb = !isNativeApp && /Android/i.test(navigator.userAgent);
const APK_URL = 'https://github.com/Vital-OS/6pack-dev/releases/download/android-latest/six-pack.apk';

// Nur der initiale Standalone-Start wird anonym getrackt; Hash-Routen und Native bleiben aus.
if (typeof window !== 'undefined' && !isNativeApp && isStandaloneLandingHash(window.location.hash)) {
  initAnalytics();
  trackAppOpened();
}

function AndroidApkBanner() {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('sixpack-apk-banner') === '1');
  if (!isAndroidWeb || dismissed) return null;
  return (
    <div className="px-4 py-2 flex items-center justify-between gap-3 text-[12px]" style={{ background: 'linear-gradient(90deg, #134e4a, #0f172a)', borderBottom: '1px solid rgba(94,234,212,.25)' }}>
      <span style={{ color: '#5eead4' }}>📱 Android erkannt – hol dir die Android-App „Six Pack“ als APK:</span>
      <span className="flex items-center gap-2">
        <a href={APK_URL} download="six-pack.apk" className="px-3 py-1 rounded font-semibold" style={{ background: '#5eead4', color: '#0a0a0a', textDecoration: 'none' }}>⬇️ APK</a>
        <button onClick={() => { localStorage.setItem('sixpack-apk-banner', '1'); setDismissed(true); }} style={{ color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }} aria-label="Schließen">✕</button>
      </span>
    </div>
  );
}

// Login nur für den Workout-Sync: dieselbe Firebase-uid wie in der Fitness-App,
// damit dort das hier geloggte Workout am selben Tag gelesen wird.
function SyncSettings({ state }) {
  const { user, pending } = state;
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submitLogin(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setLoginError('');
    try { await loginEmail(fields.get('email'), fields.get('password')); setLoginOpen(false); }
    catch { setLoginError('Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen.'); }
    finally { setBusy(false); }
  }
  return (
    <div className="px-4 pb-4">
      <div className="flex items-center justify-between gap-3 text-[11px] font-semibold" style={{ color: 'var(--dim, #888)' }}>
        <span>
          {user ? `Sync: ${user.email || user.uid}` : 'Nicht angemeldet — Workouts bleiben auf diesem Gerät'}
          {pending > 0 && ` · ${pending} wartet`}
        </span>
        <button
          onClick={() => {
            if (isNativeApp && !user) return setLoginOpen(open => !open);
            (user ? signOutUser() : signInGoogle()).catch((e) => console.warn('[sixpack] Auth:', e));
          }}
          className="underline"
        >
          {user ? 'Abmelden' : 'Anmelden'}
        </button>
      </div>
      {loginOpen && !user && <form onSubmit={submitLogin} className="pt-3 flex flex-col gap-2">
        <label>E-Mail<input name="email" type="email" autoComplete="username" required className="block w-full bg-black text-white border p-2" /></label>
        <label>Passwort<input name="password" type="password" autoComplete="current-password" required className="block w-full bg-black text-white border p-2" /></label>
        <button type="submit" disabled={busy}>{busy ? 'Anmelden …' : 'Mit E-Mail anmelden'}</button>
        {loginError && <p role="alert">{loginError}</p>}
      </form>}
    </div>
  );
}

const subscribeRoute = cb => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };
function Root() {
  const route = useSyncExternalStore(subscribeRoute, () => location.hash.replace(/^#\/?/, '').replace(/^setup$/, 'settings'), () => '');
  const [state, setState] = useState({ user: null, pending: 0 });
  useEffect(() => subscribeSync(setState), []);
  useEffect(() => {
    let disposed = false;
    let stop;
    watchNativeResume(() => document.dispatchEvent(new Event('visibilitychange'))).then(cleanup => {
      if (disposed) cleanup(); else stop = cleanup;
    });
    return () => { disposed = true; stop?.(); };
  }, []);
  const skills = route === 'skills' || route.startsWith('skills/');
  return (
    <main data-theme={skills ? 'skills' : 'sixpack'} className={`flex w-full flex-col ${skills ? 'overflow-y-auto' : 'overflow-hidden'}`} style={{ width: '100%', maxWidth: 'none', height: '100dvh', minHeight: '100dvh', margin: 0, background: '#0a0a0a' }}>
      {!skills && <AndroidApkBanner />}
      {skills ? <>
        <header className="shrink-0 px-5 py-3">
          <button type="button" onClick={() => { location.hash = ''; }} aria-label="Zu 6Pack wechseln" className="min-h-11 font-bold" style={{ color: 'var(--accent)' }}>Core Skills <span aria-hidden="true">⇄</span> 6PP</button>
        </header>
        <SkillsEmbed uid={state.user?.uid || 'local'} route={route.replace(/^skills\/?/, '')} onRouteChange={next => { location.hash = next ? `skills/${next}` : 'skills'; }} onWorkoutComplete={submitWorkout} />
      </> : <SixPackEmbed standaloneEat route={route} onRouteChange={next => { location.hash = next; }} uid={state.user?.uid || 'local'} setupContent={<SyncSettings state={state} />} onWorkoutComplete={submitWorkout} loadRemoteProgram={loadProgram} saveRemoteProgram={saveProgram} enablePush={isNativeApp ? undefined : enableSixpackPush} localReminders={nativeReminderDelivery} />}
    </main>
  );
}

watchStandaloneSixpackPush();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
