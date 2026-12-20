import { videoDescriptor } from './exerciseMedia.js';

// Offline-Cache für Übungs-Loops (Datei-Videos). Cache Storage statt localStorage/IndexedDB:
// speichert Responses effizient als Blobs; unterliegt dem Speicherlimit des Browsers. Eigener Cache-Name ohne SW-Präfix,
// damit der Shell-Service-Worker ihn beim Update nicht räumt. YouTube/Vimeo-Embeds sind
// cross-origin-iframes und lassen sich nicht cachen.
const VIDEO_CACHE = 'sixpack-videos-v1';
const inflight = new Map();
let downloadQueue = Promise.resolve();

function supported() {
  return typeof caches !== 'undefined' && typeof fetch === 'function';
}

// https-Dateien und eigene Clips derselben Origin (./videos/…, /videos/…); nicht protokoll-relativ (//).
export function isCacheableVideo(url) {
  return videoDescriptor(url)?.kind === 'file';
}

// Cache-Schlüssel: https-URLs unverändert (bestehende Einträge bleiben gültig), relative gegen die
// aktuelle Seite aufgelöst, damit der Schlüssel nicht vom Routen-Pfad abhängt.
function cacheKey(url) {
  try { const key = new URL(url, globalThis.location?.href); key.hash = ''; return key.href; } catch { return url; }
}

async function openCache() {
  return supported() ? caches.open(VIDEO_CACHE) : null;
}

const opaqueHosts = new Set(['cdn.caliverse.app', 'cfvideo.athleanx.com']);

async function hasMediaWorker() {
  const controller = globalThis.navigator?.serviceWorker?.controller;
  if (!controller || typeof MessageChannel === 'undefined') return false;
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = ready => { clearTimeout(timer); channel.port1.close(); channel.port2.close(); resolve(ready); };
    const timer = setTimeout(() => finish(false), 500);
    channel.port1.onmessage = event => finish(event.data === true);
    controller.postMessage({ type: 'SIXPACK_VIDEO_CACHE_READY' }, [channel.port2]);
  });
}

// Opaque fetches hide HTTP failures. Verify that native media can decode the
// public source before calling that entry offline-ready.
function verifyNativeVideo(url) {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const finish = ok => { clearTimeout(timer); video.onloadeddata = null; video.onerror = null; video.removeAttribute('src'); video.load(); resolve(ok); };
    const timer = setTimeout(() => finish(false), 20000);
    video.muted = true;
    video.preload = 'auto';
    video.onloadeddata = () => finish(true);
    video.onerror = () => finish(false);
    video.src = url;
  });
}

// Liefert eine Blob-URL aus dem Cache oder null, wenn (noch) nicht gecacht.
export async function getCachedVideoBlobUrl(url) {
  try {
    const cache = await openCache();
    const hit = cache && await cache.match(cacheKey(url));
    if (!hit) return null;
    if (hit.type === 'opaque') return await hasMediaWorker() ? cacheKey(url) : null;
    return URL.createObjectURL(await hit.blob());
  } catch { return null; }
}

// Lädt ein Video einmalig in den Cache (CORS, ohne Credentials). Fehler sind still:
// dann spielt der Runner einfach direkt von der Quelle.
export function cacheVideo(url) {
  if (!isCacheableVideo(url) || !supported()) return Promise.resolve(false);
  const key = cacheKey(url);
  if (inflight.has(key)) return inflight.get(key);
  const job = downloadQueue.then(async () => {
    try {
      const cache = await openCache();
      const existing = await cache.match(key);
      if (existing) return existing.type !== 'opaque' || await hasMediaWorker();
      let res;
      try {
        res = await fetch(key, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(120000) });
      } catch (error) {
        if (!opaqueHosts.has(new URL(key).hostname) || !await hasMediaWorker()) throw error;
        res = await fetch(key, { mode: 'no-cors', credentials: 'omit', signal: AbortSignal.timeout(120000) });
        if (res.type !== 'opaque' || !await verifyNativeVideo(key)) return false;
        await cache.put(key, res);
        return true;
      }
      if (res.status !== 200 || res.headers.has('content-range')) return false;
      const blob = await res.blob();
      if (!blob.size || !/^(video\/|application\/octet-stream)/i.test(blob.type)) return false;
      await cache.put(key, new Response(blob, { headers: { 'Content-Type': blob.type } }));
      return true;
    } catch { return false; } finally { inflight.delete(key); }
  });
  downloadQueue = job;
  inflight.set(key, job);
  return job;
}

// Wie viele der Videos liegen bereits offline bereit? (Nur Anzeige, ändert nichts.)
export async function countCachedVideos(urls) {
  const list = [...new Set(urls)].filter(isCacheableVideo);
  if (!list.length || !supported()) return { cached: 0, total: list.length };
  try {
    const cache = await openCache();
    let cached = 0;
    for (const url of list) if (cache && await cache.match(cacheKey(url))) cached += 1;
    return { cached, total: list.length };
  } catch { return { cached: 0, total: list.length }; }
}

// Nacheinander statt parallel, damit das Laden den Runner und das laufende Video nicht ausbremst.
export async function cacheVideos(urls) {
  for (const url of new Set(urls)) await cacheVideo(url);
}

// Storage needs a network request to resolve download URLs, even with Firestore's
// persistent cache. Retain the mapping locally; only use it if the file is cached.
export async function resolveVideoDownloadUrl(record, resolve) {
  const fingerprint = JSON.stringify([record.storagePath, record.sizeBytes, record.duration, record.contentType]);
  const indexKey = () => new URL(`/__sixpack-video-index__/${encodeURIComponent(record.storagePath)}`, globalThis.location.href).href;
  async function localUrl() {
    try {
      const cache = await openCache();
      const entry = await cache?.match(indexKey());
      const saved = entry && await entry.json();
      if (saved?.fingerprint === fingerprint && await cache.match(cacheKey(saved.url))) return saved.url;
    } catch { /* Device storage may be unavailable. */ }
    return null;
  }
  if (globalThis.navigator?.onLine === false) {
    const saved = await localUrl();
    if (saved) return saved;
    throw new Error('Das Video ist auf diesem Gerät noch nicht offline gespeichert.');
  }
  try {
    const resolved = new URL(await resolve());
    // A replacement may reuse its Storage path and download token. Different
    // file metadata must also invalidate the browser's and our local cache.
    resolved.searchParams.set('sixpackVersion', `${record.sizeBytes}-${record.duration}`);
    const url = resolved.href;
    try {
      const cache = await openCache();
      await cache?.put(indexKey(), new Response(JSON.stringify({ fingerprint, url }), { headers: { 'Content-Type': 'application/json' } }));
    } catch { /* Playback still works if device storage is unavailable. */ }
    return url;
  } catch (error) {
    const saved = await localUrl();
    if (saved) return saved;
    throw error;
  }
}
