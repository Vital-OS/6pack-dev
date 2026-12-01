// Real Chromium regression: native Cache Storage survives a reload/offline mode,
// and the actual worker emits only the selected video frames.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { build } from 'esbuild';
const dir = await mkdtemp(join(tmpdir(), 'sixpack-video-test-'));
let chrome;
let server;
let mediaServer;
let socket;
try {
  const fixture = join(dir, 'source.mp4');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=96x96:r=30:d=1', '-f', 'lavfi', '-i', 'color=green:s=96x96:r=30:d=1', '-f', 'lavfi', '-i', 'color=blue:s=96x96:r=30:d=1', '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]', '-map', '[v]', '-c:v', 'libx264', '-g', '90', '-pix_fmt', 'yuv420p', fixture]);
  const worker = await build({ entryPoints: ['exerciseClipWorker.js'], bundle: true, write: false, format: 'esm' });
  const cache = await build({ entryPoints: ['videoCache.js'], bundle: true, write: false, format: 'esm' });
  const video = await readFile(fixture);
  let videoRequests = 0;
  const extension = (await readFile(new URL('../videoOfflineSW.js', import.meta.url), 'utf8')).replaceAll('cdn.caliverse.app', '127.0.0.1');
  const cacheModule = (await build({ entryPoints: ['videoCache.js'], bundle: true, write: false, format: 'esm' })).outputFiles[0].text.replaceAll('cdn.caliverse.app', '127.0.0.1').replaceAll('^https:', '^https?:');
  let mediaRequests = 0;
  mediaServer = createServer((req, res) => { mediaRequests++; res.setHeader('Content-Type', 'video/mp4'); res.end(video); });
  await new Promise(resolve => mediaServer.listen(0, '127.0.0.1', resolve));
  const mediaOrigin = `http://127.0.0.1:${mediaServer.address().port}`;
  server = createServer((req, res) => {
    if (req.url === '/source.mp4') { videoRequests++; res.setHeader('Content-Type', 'video/mp4'); res.end(video); }
    else if (req.url === '/worker.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(worker.outputFiles[0].text); }
    else if (req.url === '/cache.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(cacheModule); }
    else if (req.url === '/sw.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(`self.addEventListener('install', e => e.waitUntil(self.skipWaiting())); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));\n${extension}`); }
    else { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>6Pack video test</title>'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  chrome = spawn('chromium', ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, origin], { stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Chromium startup timed out')), 15000);
    chrome.stderr.on('data', chunk => {
      stderr += chunk;
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    chrome.once('exit', code => { clearTimeout(timer); reject(new Error(`Chromium exited: ${code}`)); });
  });
  const debuggerOrigin = endpoint.replace('ws:', 'http:').split('/devtools/')[0];
  const targets = await (await fetch(`${debuggerOrigin}/json/list`)).json();
  const target = targets.find(item => item.type === 'page');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    const job = pending.get(data.id);
    if (job) { pending.delete(data.id); data.error ? job.reject(new Error(data.error.message)) : job.resolve(data.result); }
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => { const key = ++id; pending.set(key, { resolve, reject }); socket.send(JSON.stringify({ id: key, method, params })); });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  await call('Page.enable');
  await call('Page.navigate', { url: origin });
  // Wait on a real document condition instead of an arbitrary startup delay.
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate('document.readyState === "complete"')) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(await evaluate(`import('/cache.js').then(m => m.cacheVideo('./source.mp4'))`), true);
  assert.equal(videoRequests, 1);
  await call('Page.reload');
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate('document.readyState === "complete"')) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  // Load the app module first, then disable networking as on an installed PWA.
  await evaluate(`import('/cache.js').then(m => globalThis.videoCache = m)`);
  await call('Network.enable');
  await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  const offline = await evaluate(`(async () => {
    const src = await videoCache.getCachedVideoBlobUrl('./source.mp4');
    const player = document.createElement('video'); player.muted = true;
    const loaded = new Promise((resolve, reject) => { player.onloadeddata = () => resolve(player.duration); player.onerror = () => reject(new Error('Offline video failed')); });
    player.src = src; document.body.append(player);
    const duration = await loaded; await player.play();
    return { duration, playing: !player.paused, src };
  })()`);
  assert.equal(offline.duration, 3);
  assert(offline.playing && offline.src.startsWith('blob:'));
  assert.equal(videoRequests, 1, 'Offline playback after reload makes no video request');
  await call('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await evaluate(`(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    return true;
  })()`);
  assert.equal(await evaluate(`videoCache.cacheVideo('${mediaOrigin}/opaque.mp4')`), true, 'A verified non-CORS file can be cached through the media worker');
  const mediaRequestCount = mediaRequests;
  await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  const opaquePlayback = await evaluate(`(async () => {
    const src = await videoCache.getCachedVideoBlobUrl('${mediaOrigin}/opaque.mp4');
    const player = document.createElement('video'); player.muted = true;
    const loaded = new Promise((resolve, reject) => { player.onloadeddata = () => resolve(player.duration); player.onerror = () => reject(new Error('Opaque offline video failed')); });
    player.src = src; document.body.append(player);
    const duration = await loaded; await player.play(); return { duration, playing: !player.paused };
  })()`);
  assert.equal(opaquePlayback.duration, 3);
  assert(opaquePlayback.playing);
  assert.equal(mediaRequests, mediaRequestCount, 'A non-CORS video plays offline without touching its host');
  await call('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const cut = await evaluate(`(async () => {
    const source = await (await fetch('/source.mp4')).blob();
    const worker = new Worker('/worker.js', { type: 'module' });
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { worker.terminate(); reject(new Error('Cut timeout')); }, 20000);
      worker.onmessage = ({ data }) => {
        if (data.type === 'error') { clearTimeout(timer); reject(new Error(data.message)); }
        if (data.type === 'done') { clearTimeout(timer); resolve(data.result); }
      };
      worker.postMessage({ file: source, start: 1.1, end: 1.9, exact: true });
    });
    worker.terminate();
    const bytes = new Uint8Array(await result.file.arrayBuffer());
    return { duration: result.durationSeconds, base64: btoa(Array.from(bytes, c => String.fromCharCode(c)).join('')) };
  })()`);
  assert(Math.abs(cut.duration - 0.8) < 0.06, `Cut duration: ${cut.duration}`);
  const output = join(dir, 'cut.mp4');
  await writeFile(output, Buffer.from(cut.base64, 'base64'));
  const frames = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', output, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  for (let offset = 0; offset < frames.length; offset += 96 * 96 * 3) {
    assert(frames[offset + 1] > frames[offset] + 30 && frames[offset + 1] > frames[offset + 2] + 30, 'Removed red/blue frames must not exist in output');
  }
  console.log('Chromium: offline video plays after reload with zero network requests; non-CORS media plays offline through the shared worker; actual cut contains only 0.8s green frames.');
} finally {
  socket?.close();
  if (chrome && chrome.exitCode == null) { chrome.kill(); await new Promise(resolve => chrome.once('exit', resolve)); }
  await new Promise(resolve => server ? server.close(resolve) : resolve());
  await new Promise(resolve => mediaServer ? mediaServer.close(resolve) : resolve());
  await rm(dir, { recursive: true, force: true });
}
