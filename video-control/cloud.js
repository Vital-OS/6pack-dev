import { getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import { getBlob, getDownloadURL, getStorage, ref } from 'firebase/storage';
import { firestoreDb } from '../firebaseDb.js';
import { uploadExerciseVideo } from '../exerciseVideoCloud.js';
import { serverCut, serverStatus } from './serverApi.js';
import { config } from '../firebaseConfig.js';
import { EXERCISE_VIDEO_COLLECTION, parseExerciseVideoRecord, normalizeClip, planExerciseClipUpload } from '../exerciseVideo.js';

// photoAuth initialisiert dieselbe Default-App vor dem Aufruf dieser Funktionen.
// Persistenter lokaler Cache: die Videoliste steht beim Öffnen sofort aus dem
// IndexedDB-Cache da, statt bis zur Server-Antwort leer zu bleiben.
const db = () => firestoreDb(getApp());

export async function canManageTeam(user) {
  const token = await user.getIdTokenResult();
  if (token.claims.coach === true || user.uid === '59ole36uNpNwml5H6VDYCXyCME92') return true;
  const role = await getDoc(doc(db(), 'roles', user.uid));
  return role.exists() && role.data()?.role === 'coach';
}

export function watchVideos(onChange, onError) {
  return onSnapshot(collection(db(), EXERCISE_VIDEO_COLLECTION), { includeMetadataChanges: true }, snapshot => {
    onChange(snapshot.docs.map(item => {
      const data = item.data();
      const parsed = parseExerciseVideoRecord(item.id, data);
      return { ...data, id: item.id, valid: Boolean(parsed), createdAt: data.createdAt?.toDate?.()?.toISOString() || '' };
    }), { fromCache: snapshot.metadata.fromCache });
  }, onError);
}

// Auf localhost werden Videos über den lokalen coach-api-Cache
// (/videos/api/cache) ausgeliefert, statt bei jedem Aufruf Firebase neu zu laden.
const localVideoCache = new Map();
function isLocalHost() {
  const host = typeof location !== 'undefined' ? location.hostname : '';
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

export function videoUrl(record) {
  if (!record.valid) return Promise.reject(new Error('Ungültige Zuordnung. Übungs-ID und Speicherpfad prüfen.'));
  const storage = getStorage(getApp(), `gs://${config.storageBucket}`);
  return getDownloadURL(ref(storage, record.storagePath)).then((url) => {
    if (!isLocalHost()) return url;
    if (localVideoCache.has(record.storagePath)) return localVideoCache.get(record.storagePath);
    const local = fetch('/videos/api/cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, name: record.id }),
    }).then((response) => {
      if (!response.ok) throw new Error('Lokaler Video-Cache nicht erreichbar.');
      return response.json();
    }).then(({ id }) => `/videos/api/cache/${id}`).catch(() => url);
    localVideoCache.set(record.storagePath, local);
    return local;
  });
}

export async function setVideoStatus(id, status) {
  if (!getAuth(getApp()).currentUser) throw new Error('Bitte erneut anmelden.');
  if (!['pending', 'approved'].includes(status)) throw new Error('Ungültiger Status.');
  await updateDoc(doc(db(), EXERCISE_VIDEO_COLLECTION, id), { status });
}

// Replace the Storage object with a physically cut file; never save only a range.
// Ist der Heimserver erreichbar (Tailnet/localhost), schneidet ffmpeg dort —
// das Vollvideo wird dann nie aufs Handy geladen. Jede Störung fällt auf den
// lokalen Worker-Schnitt im Browser zurück.
export async function setVideoClip(record, start, end, { onProgress } = {}) {
  const user = getAuth(getApp()).currentUser;
  if (!user || user.uid !== record.uploaderUid) throw new Error('Nur eigene Videos können geschnitten werden.');
  const clip = normalizeClip(record.duration, start, end);
  if (clip.error || clip.start == null || clip.end == null) throw new Error(clip.error || 'Ungültiger Ausschnitt.');
  const storage = getStorage(getApp(), `gs://${config.storageBucket}`);
  const fileRef = ref(storage, record.storagePath);
  let cut = null;
  const server = await serverStatus();
  if (server?.ffmpeg) {
    onProgress?.('Schnitt läuft auf dem Server …');
    try {
      cut = await serverCut({ url: await getDownloadURL(fileRef), start: clip.start, end: clip.end });
    } catch {
      onProgress?.('Server-Schnitt nicht erreichbar — Schnitt im Browser …');
    }
  }
  if (!cut) {
    onProgress?.('Videodatei wird geladen …');
    const source = await getBlob(fileRef);
    onProgress?.('Clip wird geschnitten …');
    const { cutExerciseClip } = await import('../exerciseClipWorkerClient.js');
    cut = await cutExerciseClip(source, clip.start, clip.end, ratio => {
      onProgress?.(`Clip wird geschnitten … ${Math.round(ratio * 100)} %`);
    }, { exact: true });
  }
  const plan = planExerciseClipUpload({ durationSeconds: record.duration, start: clip.start, end: clip.end, cut });
  if (!plan.ok) throw new Error(plan.error);
  await uploadExerciseVideo({
    exerciseId: record.id,
    file: plan.file,
    durationSeconds: plan.durationSeconds,
    onProgress: progress => onProgress?.(`Clip wird hochgeladen … ${Math.round(progress.ratio * 100)} %`),
  }).done;
}
