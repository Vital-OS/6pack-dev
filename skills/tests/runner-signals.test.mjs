import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { transform } from 'esbuild';
import { createRunner } from '../runner/engine.js';
import { runnerView } from '../runner/view.js';

const skill = { id: 'test', progressions: [{ id: 'hold' }] };
async function fixture(native = false) {
  let time = 1_000_000;
  const alarms = [], tones = [];
  const win = new EventTarget();
  win.AudioContext = class {
    state = 'running'; currentTime = 0; destination = {};
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { return { frequency: {}, connect() {}, start() { tones.push(time); }, stop() {} }; }
  };
  const doc = new EventTarget();
  doc.defaultView = win; doc.visibilityState = 'visible';
  const { code } = await transform(await readFile(new URL('../runner/signals.js', import.meta.url), 'utf8'), { format: 'cjs' });
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports,
    Date: { now: () => time },
    require: () => ({ syncNativeRestAlarm: async deadline => { alarms.push(deadline); return native && Number.isFinite(deadline); } }),
  });
  const runner = createRunner({ skill, stage: 0,
    blocks: [{ name: 'Hold', type: 'hold', sets: 2, seconds: 20, restSeconds: 90 }],
    now: () => time, setInterval: () => 1, clearInterval() {},
  });
  const stop = module.exports.attachRestSignals(runner, doc);
  doc.dispatchEvent(new Event('pointerdown'));
  return { runner, alarms, tones, stop, doc, advance: ms => { time += ms; },
    visibility: async state => { doc.visibilityState = state; doc.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); },
  };
}

test('browser rest survives an app switch, catches up into overtime and signals once on return', async () => {
  const f = await fixture();
  try {
    f.runner.skip(); f.advance(4000); f.runner.finishSet();
    await f.visibility('hidden');
    assert.equal(f.runner.paused, false);
    assert.equal(f.alarms.at(-1), 1_094_000);
    f.advance(93000);
    await f.visibility('visible');
    assert.equal(runnerView(f.runner).value, '+3');
    assert.equal(f.runner.phase, 'rest');
    assert.equal(f.tones.length, 1);
    await f.visibility('visible'); assert.equal(f.tones.length, 1);
    assert.equal(f.alarms.at(-1), undefined, 'return cancels the OS alarm');
  } finally { f.stop(); }
});

test('native scheduled rest alarm suppresses a duplicate browser tone when returning', async () => {
  const f = await fixture(true);
  try {
    f.runner.skip(); f.runner.finishSet();
    await f.visibility('hidden'); f.advance(100000);
    await f.visibility('visible');
    assert.equal(runnerView(f.runner).value, '+10');
    assert.equal(f.tones.length, 0);
  } finally { f.stop(); }
});

test('an explicit pause remains paused across app switches and does not schedule an alarm', async () => {
  const f = await fixture(true);
  try {
    f.runner.skip(); f.runner.finishSet(); f.runner.pause();
    await f.visibility('hidden'); f.advance(120000); await f.visibility('visible');
    assert.equal(runnerView(f.runner).value, 90);
    assert.equal(f.runner.paused, true);
    assert(!f.alarms.some(Number.isFinite));
    assert.equal(f.tones.length, 0);
  } finally { f.stop(); }
});
