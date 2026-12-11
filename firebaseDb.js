// Gemeinsame Firestore-Instanz mit persistentem lokalem Cache (IndexedDB):
// Listen rendern beim Kaltstart sofort aus dem Cache, der Server bestätigt nur noch.
// Ohne IndexedDB (z. B. Safari privat) oder wenn die Instanz schon existiert
// (z. B. sixpackCloud.js), fällt es auf die bestehende/memory Instanz zurück.
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

function hasIndexedDB() {
  try { return typeof indexedDB !== 'undefined'; } catch { return false; }
}

export function firestoreDb(app) {
  if (hasIndexedDB()) {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      });
    } catch {
      // Firestore für diese App bereits initialisiert — bestehende Instanz nutzen.
    }
  }
  return getFirestore(app);
}
