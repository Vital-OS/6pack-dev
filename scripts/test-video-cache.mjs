import assert from 'node:assert/strict';
import { cacheVideo, cacheVideos, getCachedVideoBlobUrl, isCacheableVideo, resolveVideoDownloadUrl } from '../videoCache.js';

const entries = new Map();
const cache = {
  match: async key => entries.get(key)?.clone(),
  put: async (key, response) => { entries.set(key, response.clone()); },
};
globalThis.location = { href: 'https://sixpack.test/app/' };
globalThis.caches = { open: async () => cache };
let requests = 0;
let active = 0;
let maxActive = 0;
let offline = false;
globalThis.fetch = async url => {
  requests++;
  if (offline) throw new TypeError('offline');
  active++; maxActive = Math.max(active, maxActive);
  await new Promise(resolve => setTimeout(resolve, 2));
  active--;
  if (url.includes('html')) return new Response('error page', { headers: { 'Content-Type': 'text/html' } });
  if (url.includes('partial')) return new Response('part', { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 0-3/100' } });
  return new Response('complete video', { headers: { 'Content-Type': 'video/mp4' } });
};
assert(!isCacheableVideo('https://www.youtube.com/watch?v=HR_1AqBmVAU'));
assert(!isCacheableVideo('https://vimeo.com/123456'));
assert(!isCacheableVideo('//other.test/video.mp4'));
await Promise.all([cacheVideo('./clip.mp4#t=1'), cacheVideo('https://sixpack.test/app/clip.mp4#t=2')]);
assert.equal(requests, 1, 'Canonical URL deduplicates concurrent downloads, ignoring playback fragments');
await Promise.all([cacheVideos(['./two.mp4', './three.mp4']), cacheVideos(['./four.mp4', './two.mp4'])]);
assert.equal(maxActive, 1, 'All callers share one download queue');
assert.equal(requests, 4);
assert.equal(await cacheVideo('./partial.mp4'), false);
assert.equal(await cacheVideo('./html.mp4'), false);
assert(!entries.has('https://sixpack.test/app/partial.mp4'));
assert(!entries.has('https://sixpack.test/app/html.mp4'));
const record = { storagePath: 'exerciseVideos/test/owner', duration: 2, sizeBytes: 14, contentType: 'video/mp4' };
const url = 'https://sixpack.test/app/clip.mp4';
const versioned = await resolveVideoDownloadUrl(record, async () => url);
assert.notEqual(versioned, url);
await cacheVideo(versioned);
offline = true;
const requestCount = requests;
assert.equal(await cacheVideo('./clip.mp4'), true);
assert.equal(requests, requestCount, 'Previously cached bytes never need a network request');
const blobUrl = await getCachedVideoBlobUrl('./clip.mp4#t=1');
assert.match(blobUrl, /^blob:/);
// Node's native fetch can still read object URLs when the mocked network is offline.
const { resolveObjectURL } = await import('node:buffer');
assert.equal(await resolveObjectURL(blobUrl).text(), 'complete video');
URL.revokeObjectURL(blobUrl);
const fail = async () => { throw new Error('Storage offline'); };
assert.equal(await resolveVideoDownloadUrl(record, fail), versioned, 'Download URL survives an offline restart');
await assert.rejects(resolveVideoDownloadUrl({ ...record, sizeBytes: 15 }, fail), /Storage offline/, 'Changed files cannot use stale metadata');
Object.defineProperty(globalThis.navigator, 'onLine', { value: false, configurable: true });
assert.equal(await resolveVideoDownloadUrl(record, () => { throw new Error('Must not contact Storage offline'); }), versioned);
delete globalThis.navigator.onLine;
entries.delete(versioned);
await assert.rejects(resolveVideoDownloadUrl(record, fail), /Storage offline/, 'A URL without local video bytes is not offline ready');
offline = false;
const oldPut = cache.put;
cache.put = async () => { throw new DOMException('Full', 'QuotaExceededError'); };
assert.equal(await cacheVideo('./quota.mp4'), false);
cache.put = oldPut;
assert.equal(await cacheVideo('./quota.mp4'), true, 'Failed downloads can be retried');
console.log('Video cache: persistent bytes and URL mapping, offline playback, sequential downloads, deduplication, partial/error rejection and quota retry passed.');
