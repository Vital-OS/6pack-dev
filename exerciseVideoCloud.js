// Upload und Abo für eigene Übungsvideos. Dateien liegen in Firebase Storage,
// die Zuordnung in Firestore. Die bestehende App-Instanz wird wiederverwendet.

import { getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getFirestore, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteObject, getBlob, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { resolveVideoDownloadUrl } from './videoCache.js';
import { config } from './firebaseConfig.js';
import {
  EXERCISE_VIDEO_COLLECTION,
  buildExerciseVideoRecord,
  contentTypeForFile,
  exerciseVideoStoragePath,
  mapDeleteError,
  mapMoveError,
  mapUploadError,
  parseExerciseVideoRecord,
  planExerciseVideoMove,
} from './exerciseVideo.js';

const BUCKET = `gs://${config.storageBucket}`;

function hostApp() {
  const apps = getApps();
  return apps.find(app => app.name === '[DEFAULT]') || apps[0] || null;
}

function services() {
  const app = hostApp();
  if (!app) return null;
  return { app, db: getFirestore(app), storage: getStorage(app, BUCKET), auth: getAuth(app) };
}

// Auf localhost/Tailnet liest die App die Zuordnungen über die coach-api
// (app <- coach-api <- Firestore) statt direkt per Firestore-Subscription.
function isLocalHost() {
  const host = typeof location !== 'undefined' ? location.hostname : '';
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

async function fetchExerciseVideosViaApi(live) {
  if (live.auth.authStateReady) await live.auth.authStateReady();
  const user = live.auth.currentUser;
  if (!user) throw new Error('Bitte anmelden.');
  const token = await user.getIdToken();
  const response = await fetch('/videos/api/exercise-videos', { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`coach-api ${response.status}`);
  const { videos } = await response.json();
  const entries = await Promise.all((videos || []).map(async (item) => {
    const record = parseExerciseVideoRecord(item.id, item);
    if (!record) return null;
    try {
      const url = await resolveVideoDownloadUrl(record, () => getDownloadURL(ref(live.storage, record.storagePath)));
      return [record.exerciseId, { ...record, url }];
    } catch {
      return [record.exerciseId, { ...record, url: '' }];
    }
  }));
  return Object.fromEntries(entries.filter(Boolean));
}

function watchExerciseVideosViaApi(live, onChange) {
  let active = true;
  const poll = async () => {
    if (!active) return;
    try { onChange(await fetchExerciseVideosViaApi(live)); } catch { /* letzter Stand bleibt. */ }
  };
  poll();
  const timer = setInterval(poll, 60000);
  const onFocus = () => poll();
  globalThis.addEventListener?.('focus', onFocus);
  document.addEventListener?.('visibilitychange', onFocus);
  return () => { active = false; clearInterval(timer); globalThis.removeEventListener?.('focus', onFocus); document.removeEventListener?.('visibilitychange', onFocus); };
}

export function watchExerciseVideos(onChange) {
  const live = services();
  if (!live) {
    onChange({});
    return () => {};
  }
  if (isLocalHost()) return watchExerciseVideosViaApi(live, onChange);
  let ticket = 0;
  return onSnapshot(collection(live.db, EXERCISE_VIDEO_COLLECTION), (snap) => {
    const mine = ++ticket;
    Promise.all(snap.docs.map(async (docSnap) => {
      const record = parseExerciseVideoRecord(docSnap.id, docSnap.data());
      if (!record) return null;
      try {
        const url = await resolveVideoDownloadUrl(record, () => getDownloadURL(ref(live.storage, record.storagePath)));
        return [record.exerciseId, { ...record, url }];
      } catch {
        // Ohne URL spielt der Fallback; die Zuordnung bleibt für die Besitzprüfung.
        return [record.exerciseId, { ...record, url: '' }];
      }
    })).then((entries) => {
      if (mine !== ticket) return;
      onChange(Object.fromEntries(entries.filter(Boolean)));
    }).catch(() => {
      if (mine === ticket) onChange({});
    });
  }, () => onChange({}));
}

function waitForTask(task, onProgress) {
  return new Promise((resolve, reject) => {
    task.on('state_changed', (snapshot) => {
      const total = snapshot.totalBytes || 0;
      onProgress?.({
        loaded: snapshot.bytesTransferred,
        total,
        ratio: total > 0 ? snapshot.bytesTransferred / total : 0,
      });
    }, reject, () => resolve(task.snapshot));
  });
}

// Resumable Upload. `cancel` bricht den laufenden Task ab.
// Pfad ist exerciseVideos/{exerciseId}/{uid}: höchstens ein Objekt pro Konto
// und Übung. Ein erneuter Upload überschreibt dieses Objekt.
export function uploadExerciseVideo({
  exerciseId, file, durationSeconds, clipStart, clipEnd, onProgress,
} = {}) {
  let task = null;
  let cancelled = false;
  const done = (async () => {
    const contentType = contentTypeForFile(file);
    const sizeBytes = Number.isInteger(file?.size) ? file.size : 0;
    const live = services();
    if (!live) {
      const error = new Error('Firebase ist in dieser Ansicht nicht bereit.');
      error.code = 'storage/unauthenticated';
      throw error;
    }
    if (live.auth.authStateReady) await live.auth.authStateReady();
    if (cancelled) {
      const error = new Error('Upload abgebrochen.');
      error.code = 'storage/canceled';
      throw error;
    }
    const uid = live.auth.currentUser?.uid;
    if (!uid) {
      const error = new Error('Bitte anmelden und erneut versuchen.');
      error.code = 'storage/unauthenticated';
      throw error;
    }
    // Vor dem Upload: gehört die Zuordnung schon einem anderen Konto, lehnen
    // die Rules das Dokument ab. Dann gar nicht erst hochladen.
    const docRef = doc(live.db, EXERCISE_VIDEO_COLLECTION, exerciseId);
    const existing = await getDoc(docRef).catch(() => null);
    if (cancelled) {
      const error = new Error('Upload abgebrochen.');
      error.code = 'storage/canceled';
      throw error;
    }
    const previousUid = existing?.exists?.() ? existing.data()?.uploaderUid : null;
    if (previousUid && previousUid !== uid) {
      const error = new Error('Für diese Übung hat schon ein anderes Konto ein Video hinterlegt.');
      error.code = 'exercise-video/taken';
      throw error;
    }
    const storagePath = exerciseVideoStoragePath(exerciseId, uid);
    const built = buildExerciseVideoRecord({
      exerciseId,
      storagePath,
      uploaderUid: uid,
      contentType,
      sizeBytes,
      durationSeconds,
      clipStart,
      clipEnd,
      status: 'pending',
    });
    if (!built.ok) {
      const error = new Error(built.error);
      error.code = 'exercise-video/invalid';
      throw error;
    }
    task = uploadBytesResumable(ref(live.storage, storagePath), file, {
      contentType,
      customMetadata: { uploaderUid: uid },
    });
    await waitForTask(task, onProgress);
    const payload = { ...built.data, createdAt: existing?.exists?.() ? existing.data().createdAt : serverTimestamp() };
    try {
      await setDoc(docRef, payload);
    } catch (error) {
      // Neue Datei ohne Zuordnung nicht liegen lassen. Eine ersetzte Datei
      // bleibt, die bisherige Zuordnung zeigt weiter auf denselben Pfad.
      if (!previousUid) await deleteObject(task.snapshot.ref).catch(() => {});
      throw error;
    }
    const url = await getDownloadURL(task.snapshot.ref);
    return { exerciseId, url, status: 'pending', storagePath };
  })().catch((error) => {
    const wrapped = new Error(mapUploadError(error));
    wrapped.code = error?.code || 'exercise-video/failed';
    throw wrapped;
  });
  return {
    done,
    cancel() {
      cancelled = true;
      try { task?.cancel(); } catch { /* Der Task ist schon fertig. */ }
    },
  };
}

// Verschiebt die eigene Zuordnung auf eine Zielübung: Storage kopieren,
// neues Dokument anlegen, Quelle löschen. Status und Ausschnitt bleiben.
// onProgress({ phase, ratio }): reading | uploading | saving | cleaning.
export async function moveExerciseVideo(fromId, toId, { onProgress } = {}) {
  const report = (phase, ratio = null) => {
    try { onProgress?.({ phase, ratio }); } catch { /* UI-Callback darf den Move nicht abbrechen. */ }
  };
  try {
    const live = services();
    if (!live) {
      const error = new Error('Firebase ist in dieser Ansicht nicht bereit.');
      error.code = 'storage/unauthenticated';
      throw error;
    }
    if (live.auth.authStateReady) await live.auth.authStateReady();
    const uid = live.auth.currentUser?.uid;
    if (!uid) {
      const error = new Error('Bitte anmelden und erneut versuchen.');
      error.code = 'storage/unauthenticated';
      throw error;
    }
    const plan = planExerciseVideoMove({ fromId, toId });
    if (!plan.ok) {
      const error = new Error(plan.error);
      error.code = 'exercise-video/invalid';
      throw error;
    }
    report('reading');
    const fromRef = doc(live.db, EXERCISE_VIDEO_COLLECTION, fromId);
    const toRef = doc(live.db, EXERCISE_VIDEO_COLLECTION, toId);
    const [fromSnap, toSnap] = await Promise.all([getDoc(fromRef), getDoc(toRef)]);
    if (!fromSnap.exists()) {
      const error = new Error('Quellvideo fehlt.');
      error.code = 'exercise-video/missing';
      throw error;
    }
    const data = fromSnap.data();
    if (data?.uploaderUid !== uid) {
      const error = new Error('Dieses Video gehört einem anderen Konto.');
      error.code = 'exercise-video/taken';
      throw error;
    }
    const replaced = toSnap.exists() ? toSnap.data() : null;
    if (replaced && replaced.uploaderUid !== uid) {
      const error = new Error('Zielübung hat schon ein Video eines anderen Kontos.');
      error.code = 'exercise-video/target-taken';
      throw error;
    }
    const storagePath = exerciseVideoStoragePath(toId, uid);
    const built = buildExerciseVideoRecord({
      exerciseId: toId,
      storagePath,
      uploaderUid: uid,
      contentType: data.contentType,
      sizeBytes: data.sizeBytes,
      durationSeconds: data.duration,
      clipStart: data.clipStart,
      clipEnd: data.clipEnd,
      status: data.status || 'pending',
    });
    if (!built.ok) {
      const error = new Error(built.error);
      error.code = 'exercise-video/invalid';
      throw error;
    }
    const blob = await getBlob(ref(live.storage, data.storagePath));
    report('uploading', 0);
    const task = uploadBytesResumable(ref(live.storage, storagePath), blob, {
      contentType: built.data.contentType,
      customMetadata: { uploaderUid: uid },
    });
    await waitForTask(task, progress => report('uploading', progress.ratio));
    report('saving');
    try {
      await setDoc(toRef, { ...built.data, createdAt: replaced?.createdAt ?? serverTimestamp() });
    } catch (error) {
      // Beim Ersetzen liegt die neue Datei auf demselben Pfad wie die alte —
      // beim Rollback nicht löschen, sonst ist das bisherige Video weg.
      if (!replaced) await deleteObject(task.snapshot.ref).catch(() => {});
      throw error;
    }
    report('cleaning');
    await deleteDoc(fromRef);
    await deleteObject(ref(live.storage, data.storagePath)).catch((error) => {
      if (error?.code !== 'storage/object-not-found') throw error;
    });
    return { fromId, toId };
  } catch (error) {
    const wrapped = new Error(mapMoveError(error));
    wrapped.code = error?.code || 'exercise-video/failed';
    throw wrapped;
  }
}

// Entfernt die eigene Zuordnung und die Datei. Erst das Dokument, damit
// Detailansicht und Runner sofort zum Fallback zurückkehren.
export async function deleteExerciseVideo(exerciseId) {
  try {
    const live = services();
    if (!live) {
      const error = new Error('Firebase ist in dieser Ansicht nicht bereit.');
      error.code = 'storage/unauthenticated';
      throw error;
    }
    if (live.auth.authStateReady) await live.auth.authStateReady();
    const uid = live.auth.currentUser?.uid;
    const storagePath = uid ? exerciseVideoStoragePath(exerciseId, uid) : null;
    if (!storagePath) {
      const error = new Error('Bitte anmelden und erneut versuchen.');
      error.code = 'storage/unauthenticated';
      throw error;
    }
    const docRef = doc(live.db, EXERCISE_VIDEO_COLLECTION, exerciseId);
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      if (existing.data()?.uploaderUid !== uid) {
        const error = new Error('Dieses Video gehört einem anderen Konto.');
        error.code = 'exercise-video/taken';
        throw error;
      }
      await deleteDoc(docRef);
    }
    await deleteObject(ref(live.storage, storagePath)).catch((error) => {
      if (error?.code !== 'storage/object-not-found') throw error;
    });
    return { exerciseId };
  } catch (error) {
    const wrapped = new Error(mapDeleteError(error));
    wrapped.code = error?.code || 'exercise-video/failed';
    throw wrapped;
  }
}
