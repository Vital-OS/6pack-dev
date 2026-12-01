// Shared extension for public demo hosts which do not enable CORS. Opaque
// responses must go back to a native media request; JS cannot turn them into blobs.
const sixpackDemoHosts = new Set(['cdn.caliverse.app', 'cfvideo.athleanx.com']);
self.addEventListener('message', event => {
  if (event.data?.type === 'SIXPACK_VIDEO_CACHE_READY') event.ports[0]?.postMessage(true);
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.destination !== 'video' || !sixpackDemoHosts.has(url.hostname)) return;
  // Cached opaque files are complete responses. Let the browser consume them as
  // media; a range request must never create a partial entry in this cache.
  event.respondWith(caches.open('sixpack-videos-v1').then(async cache => {
    return await cache.match(url.href, { ignoreVary: true }) || fetch(request);
  }));
});
