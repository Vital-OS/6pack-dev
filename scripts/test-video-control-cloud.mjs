import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';
const writes = [];
const uploads = [];
const originalTimestamp = { seconds: 12345 };
let existing = { exists: () => true, data: () => ({ uploaderUid: 'owner', createdAt: originalTimestamp }) };
const deletes = [];
const blobs = [];
globalThis.__videoControlCloudTest = {
  getApps: () => [{ name: '[DEFAULT]' }], getApp: () => ({}),
  updateDoc: async (_, data) => writes.push(data),
  getAuth: () => ({ currentUser: { uid: 'owner' }, authStateReady: async () => {} }),
  getFirestore: () => ({}), getStorage: () => ({}), doc: (...parts) => parts, ref: (...parts) => parts,
  initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
  getDoc: async () => existing,
  serverTimestamp: () => 'NEW_TIMESTAMP',
  setDoc: async (_, data) => writes.push(data),
  deleteDoc: async (path) => { deletes.push(['doc', path]); },
  deleteObject: async (path) => { deletes.push(['object', path]); },
  getBlob: async () => { blobs.push(true); return new Blob(['video'], { type: 'video/mp4' }); },
  uploadBytesResumable: (_ref, data) => {
    uploads.push(data);
    return { snapshot: { ref: 'uploaded' }, on(_, progress, _error, done) { progress({ bytesTransferred: 100, totalBytes: 100 }); done(); }, cancel() {} };
  },
  getDownloadURL: async () => 'https://example.invalid/clip.mp4',
};
const compiled = await build({ entryPoints: ['exerciseVideoCloud.js'], bundle: true, write: false, format: 'cjs', platform: 'node', plugins: [{ name: 'fake-firebase', setup(builder) {
  builder.onResolve({ filter: /^firebase\// }, args => ({ path: args.path, namespace: 'fake' }));
  builder.onResolve({ filter: /exerciseClipWorkerClient\.js$/ }, () => ({ path: 'clip-worker', namespace: 'cut' }));
  builder.onLoad({ filter: /.*/, namespace: 'cut' }, () => ({ contents: 'export const cutExerciseClip = (...args) => globalThis.__videoControlCloudTest.cut(...args);' }));
  builder.onLoad({ filter: /.*/, namespace: 'fake' }, args => {
    const names = {
      'firebase/app': ['getApps', 'getApp'], 'firebase/auth': ['getAuth'],
      'firebase/firestore': ['collection', 'deleteDoc', 'doc', 'getDoc', 'getFirestore', 'initializeFirestore', 'persistentLocalCache', 'persistentMultipleTabManager', 'onSnapshot', 'serverTimestamp', 'setDoc', 'updateDoc'],
      'firebase/storage': ['deleteObject', 'getBlob', 'getDownloadURL', 'getStorage', 'ref', 'uploadBytesResumable'],
    }[args.path];
    return { contents: names.map(name => `export const ${name} = (...args) => globalThis.__videoControlCloudTest.${name}(...args);`).join('\n') };
  });
} }] });
const module = { exports: {} };
vm.runInThisContext(`(function(module, exports) { ${compiled.outputFiles[0].text}\n})`)(module, module.exports);
const { uploadExerciseVideo, moveExerciseVideo } = module.exports;
const request = { exerciseId: 'jackknifes', file: new File(['video'], 'clip.mp4', { type: 'video/mp4' }), durationSeconds: 5 };
await uploadExerciseVideo(request).done;
assert.equal(writes[0].createdAt, originalTimestamp, 'Replacement preserves immutable createdAt required by Rules');
existing = { exists: () => false };
await uploadExerciseVideo(request).done;
assert.equal(writes[1].createdAt, 'NEW_TIMESTAMP');
let finishPreflight;
globalThis.__videoControlCloudTest.getDoc = () => new Promise(resolve => { finishPreflight = resolve; });
const cancelled = uploadExerciseVideo(request);
await Promise.resolve();
cancelled.cancel();
finishPreflight({ exists: () => false });
await assert.rejects(cancelled.done, { code: 'storage/canceled' });
assert.equal(uploads.length, 2, 'Cancel during ownership check must not start a transfer');
assert.equal(writes.length, 2);

const sourceRecord = {
  exerciseId: 'jackknifes',
  storagePath: 'exerciseVideos/jackknifes/owner',
  uploaderUid: 'owner',
  contentType: 'video/mp4',
  sizeBytes: 1200,
  duration: 5,
  status: 'approved',
  clipStart: 0.5,
  clipEnd: 4.5,
};
globalThis.__videoControlCloudTest.getDoc = async (path) => {
  const id = path.at(-1);
  if (id === 'jackknifes') return { exists: () => true, data: () => sourceRecord };
  if (id === 'v_ups') return { exists: () => false };
  return { exists: () => false };
};
const movePhases = [];
await moveExerciseVideo('jackknifes', 'v_ups', { onProgress: progress => movePhases.push(progress.phase) });
for (const phase of ['reading', 'uploading', 'saving', 'cleaning']) {
  assert.ok(movePhases.includes(phase), `move progress missing ${phase}`);
}
assert.equal(blobs.length, 1);
assert.equal(writes.at(-1).exerciseId, 'v_ups');
assert.equal(writes.at(-1).storagePath, 'exerciseVideos/v_ups/owner');
assert.equal(writes.at(-1).status, 'approved');
assert.equal(writes.at(-1).clipStart, 0.5);
assert.equal(writes.at(-1).createdAt, 'NEW_TIMESTAMP');
assert.ok(deletes.some(entry => entry[0] === 'doc' && entry[1].includes('jackknifes')));
assert.ok(deletes.some(entry => entry[0] === 'object'));
await assert.rejects(moveExerciseVideo('jackknifes', 'jackknifes'), /andere Übung/);
globalThis.__videoControlCloudTest.getDoc = async (path) => {
  const id = path.at(-1);
  if (id === 'jackknifes') return { exists: () => true, data: () => sourceRecord };
  return { exists: () => true, data: () => ({ uploaderUid: 'other' }) };
};
await assert.rejects(moveExerciseVideo('jackknifes', 'v_ups'), /schon ein Video/);
console.log('Video-Control cloud: replacement timestamp, new upload timestamp, pre-transfer cancellation and move passed.');

// Exercise the actual panel write adapter: range validation, ownership, narrow update.
const panelBuild = await build({ entryPoints: ['video-control/cloud.js'], bundle: true, write: false, format: 'cjs', platform: 'node', plugins: [{ name: 'fake-panel-firebase', setup(builder) {
  builder.onResolve({ filter: /^firebase\// }, args => ({ path: args.path, namespace: 'fake' }));
  builder.onResolve({ filter: /exerciseClipWorkerClient\.js$/ }, () => ({ path: 'clip-worker', namespace: 'cut' }));
  builder.onLoad({ filter: /.*/, namespace: 'cut' }, () => ({ contents: 'export const cutExerciseClip = (...args) => globalThis.__videoControlCloudTest.cut(...args);' }));
  builder.onLoad({ filter: /.*/, namespace: 'fake' }, args => {
    const names = { 'firebase/app': ['getApp', 'getApps'], 'firebase/auth': ['getAuth'],
      'firebase/firestore': ['collection', 'doc', 'getDoc', 'getFirestore', 'initializeFirestore', 'persistentLocalCache', 'persistentMultipleTabManager', 'onSnapshot', 'updateDoc', 'setDoc', 'serverTimestamp', 'deleteDoc'],
      'firebase/storage': ['getBlob', 'getDownloadURL', 'getStorage', 'ref', 'uploadBytesResumable', 'deleteObject'] }[args.path];
    return { contents: names.map(name => `export const ${name} = (...args) => globalThis.__videoControlCloudTest.${name}(...args);`).join('\n') };
  });
} }] });
const panel = { exports: {} };
vm.runInThisContext(`(function(module, exports) { ${panelBuild.outputFiles[0].text}\n})`)(panel, panel.exports);
const own = { id: 'jackknifes', storagePath: 'exerciseVideos/jackknifes/owner', uploaderUid: 'owner', duration: 20 };
let cutArgs;
globalThis.__videoControlCloudTest.getDoc = async () => ({ exists: () => true, data: () => ({ uploaderUid: 'owner', createdAt: originalTimestamp }) });
globalThis.__videoControlCloudTest.cut = async (...args) => {
  cutArgs = args;
  return { file: new File(['actual shortened video'], 'clip.mp4', { type: 'video/mp4' }), durationSeconds: 10 };
};
await panel.exports.setVideoClip(own, 2, 12);
assert.equal(cutArgs[0] instanceof Blob, true);
assert.deepEqual(cutArgs.slice(1, 3), [2, 12]);
assert.equal(cutArgs[4].exact, true, 'No keyframe expansion outside the selected range');
assert.equal(await uploads.at(-1).text(), 'actual shortened video', 'Upload contains the cutter output, never the source');
assert.equal(writes.at(-1).duration, 10);
assert.equal(writes.at(-1).sizeBytes, uploads.at(-1).size);
assert.equal(writes.at(-1).clipStart, undefined);
assert.equal(writes.at(-1).clipEnd, undefined);
assert.equal(writes.at(-1).createdAt, originalTimestamp);
assert.equal(writes.at(-1).status, 'pending', 'An edited video needs approval again');
const count = writes.length;
const uploadCount = uploads.length;
await assert.rejects(panel.exports.setVideoClip(own, 2, 25), /außerhalb/);
await assert.rejects(panel.exports.setVideoClip({ ...own, uploaderUid: 'other' }, 2, 12), /eigene/);
globalThis.__videoControlCloudTest.cut = async () => { throw new Error('Encoding unavailable'); };
await assert.rejects(panel.exports.setVideoClip(own, 2, 12), /Encoding unavailable/);
assert.equal(writes.length, count);
assert.equal(uploads.length, uploadCount, 'No replacement on failed cutting');
console.log('Video-Control trim: physical replacement, exact mode, updated metadata, ownership and no upload on cut failure passed.');

// Server-Pfad: ein gesunder Heimserver (Tailnet) übernimmt den Schnitt — das
// Vollvideo bleibt am Rechner, der Browser lädt nur den fertigen Clip. Jede
// Störung fällt auf den lokalen Worker-Schnitt zurück.
globalThis.location = new URL('http://localhost:9150/videos/');
globalThis.__videoControlCloudTest.getBlob = async () => { throw new Error('Vollvideo sollte am Server bleiben'); };
globalThis.__videoControlCloudTest.cut = async () => { throw new Error('Lokaler Schnitt sollte entfallen'); };
let serverCuts = 0;
globalThis.fetch = async (input) => {
  const path = new URL(input).pathname;
  if (path.endsWith('/api/health')) return new Response(JSON.stringify({ ok: true, ffmpeg: true }), { headers: { 'Content-Type': 'application/json' } });
  if (path.endsWith('/api/cut')) {
    serverCuts += 1;
    if (serverCuts === 1) return new Response(new Blob(['server cut video']), { headers: { 'X-Duration-Seconds': '10' } });
    return new Response('ffmpeg kaputt', { status: 500 });
  }
  throw new Error('Unerwartete Route: ' + path);
};
await panel.exports.setVideoClip(own, 2, 12);
assert.equal(serverCuts, 1, 'Healthy server must cut on the machine');
assert.equal(await uploads.at(-1).text(), 'server cut video', 'Upload contains the server cut, never the source');
assert.equal(writes.at(-1).duration, 10, 'Duration comes from the server probe header');
// Fallback: gestörte Server-Route → lokaler Worker-Schnitt mit Quell-Download.
globalThis.__videoControlCloudTest.getBlob = async () => new Blob(['full source video'], { type: 'video/mp4' });
globalThis.__videoControlCloudTest.cut = async () => ({ file: new File(['local fallback cut'], 'clip.mp4', { type: 'video/mp4' }), durationSeconds: 10 });
await panel.exports.setVideoClip(own, 2, 12);
assert.equal(serverCuts, 2);
assert.equal(await uploads.at(-1).text(), 'local fallback cut', 'Broken server route falls back to the browser worker');
console.log('Video-Control server path: server-side cut without source download and fallback to the local worker passed.');
