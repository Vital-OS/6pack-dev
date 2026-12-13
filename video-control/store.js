// Datenlayer des Video-Controllers: Session, Videoliste (Firestore-Subscription
// mit persistentem lokalem Cache) und Teamrolle. Ansichten abonnieren nur diesen
// Store — Rendering und Editor leben in den View-Komponenten.
import { useEffect, useState } from 'react';
import { watchPhotoUser } from '../photoAuth.js';
import { canManageTeam, watchVideos } from './cloud.js';

export function problem(error) {
  if (error?.code?.includes('permission-denied') || error?.code === 'storage/unauthorized') return 'Zugriff verweigert. Anmeldung und Kontorechte prüfen.';
  if (error?.code === 'storage/object-not-found') return 'Die Zuordnung existiert, aber die Videodatei fehlt im Storage.';
  if (error?.code === 'auth/unauthorized-domain') return 'Google-Anmeldung ist für diese Adresse nicht freigeschaltet. Mit E-Mail anmelden oder http://localhost:9150/videos/ öffnen.';
  return error?.message || 'Laden fehlgeschlagen. Bitte erneut versuchen.';
}

export function useVideoLibrary() {
  const [session, setSession] = useState({ ready: false, user: null });
  const [teamManager, setTeamManager] = useState(false);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fromCache, setFromCache] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => watchPhotoUser(user => {
    setSession({ ready: true, user });
    setRecords([]);
  }, err => { setError(problem(err)); setSession({ ready: true, user: null }); }), []);
  useEffect(() => {
    setTeamManager(false);
    if (!session.user) return undefined;
    let active = true;
    setLoading(true); setError('');
    canManageTeam(session.user).then(value => { if (active) setTeamManager(value); }).catch(() => {});
    const stop = watchVideos((next, metadata) => {
      if (!active) return;
      setRecords(next); setFromCache(metadata.fromCache); setLoading(false);
    }, err => { if (active) { setError(problem(err)); setLoading(false); } });
    return () => { active = false; stop(); };
  }, [session.user, retry]);
  return { session, teamManager, records, loading, fromCache, error, retry, refresh: () => setRetry(value => value + 1) };
}
