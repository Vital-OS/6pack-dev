// Hash-Router für die Ansichten (#/list, #/grid). Bewusst hash-basiert: keine
// neuen Server-Routen nötig, und der Service Worker cached die Shell unverändert.
// setView setzt den Zustand direkt und spiegelt die Hash nur — die Ansicht
// hängt nicht am hashchange-Ereignis (feuert je nach Umgebung verzögert).
import { useEffect, useState } from 'react';

export const VIEWS = ['list', 'grid'];

function parseView(hash, fallback) {
  const view = String(hash || '').replace(/^#\/?/, '').split('/')[0];
  return VIEWS.includes(view) ? view : fallback;
}

export function useHashRoute(fallback = 'list') {
  const [view, setViewState] = useState(() => parseView(globalThis.location?.hash, fallback));
  useEffect(() => {
    const update = () => setViewState(parseView(location.hash, fallback));
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [fallback]);
  const setView = next => {
    setViewState(next);
    if (parseView(globalThis.location?.hash, fallback) !== next && globalThis.location) {
      window.location.hash = `#/${next}`;
    }
  };
  return [view, setView];
}
