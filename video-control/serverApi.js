// Optionaler Server-Pfad (Tailnet/localhost) für Video-Control: Health-Check,
// Clip-Cache und ffmpeg-Schnitt am Rechner. Fehlschlagen ist der Normalfall,
// wenn die PWA von Firebase Hosting läuft — cloud.js fällt dann auf den
// lokalen Worker-Schnitt im Browser zurück.
const HEALTH_TTL = 60000;
let cached = null;

function pageBase() {
  const href = globalThis.location?.href;
  return href && /^https?:/.test(href) ? href : null;
}

// Status des Heimserver-Pfads; null bedeutet "nur Cloud".
export async function serverStatus() {
  const base = pageBase();
  if (!base) return null;
  if (cached && Date.now() - cached.at < HEALTH_TTL) return cached.status;
  let status = null;
  try {
    const response = await fetch(new URL('api/health', base), { signal: AbortSignal.timeout(3000) });
    if (response.ok) {
      const data = await response.json();
      if (data?.ok) status = { ok: true, ffmpeg: Boolean(data.ffmpeg) };
    }
  } catch {
    status = null;
  }
  cached = { at: Date.now(), status };
  return status;
}

export function resetServerStatus() {
  cached = null;
}

// Schnitt auf dem Server; liefert dieselbe Form wie cutExerciseClip:
// { file, durationSeconds }. Wirft bei jeder Störung — der Aufrufer fällt zurück.
export async function serverCut({ url, start, end, exact = true } = {}) {
  const base = pageBase();
  if (!base) throw new Error('Kein Server-Pfad.');
  const response = await fetch(new URL('api/cut', base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, start, end, exact }),
  });
  if (!response.ok) throw new Error(`Server-Schnitt fehlgeschlagen (${response.status}).`);
  const blob = await response.blob();
  const reported = Number(response.headers.get('X-Duration-Seconds'));
  return {
    file: new File([blob], 'clip.mp4', { type: 'video/mp4' }),
    durationSeconds: Number.isFinite(reported) && reported > 0 ? reported : end - start,
  };
}
