import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import * as esbuild from 'esbuild';
import * as data from '../sixpackData.generated.js';
import * as exerciseMedia from '../exerciseMedia.js';
import * as exerciseVideo from '../exerciseVideo.js';
import * as programSync from '../programSync.js';
import * as reminder from '../reminder.js';
import * as workoutEquipment from '../workoutEquipment.js';

const mutations = [];
const location = {
  hostname: 'shell.web.app',
  protocol: 'https:',
  href: 'https://shell.web.app/#sixpack',
  _hash: '#sixpack',
  get hash() { return this._hash; },
  set hash(value) {
    mutations.push(['hash', value]);
    this._hash = value;
  },
};
let replaceStateCount = 0;
const history = {
  replaceState(_state, _title, url) {
    replaceStateCount += 1;
    mutations.push(['replaceState', url]);
    if (typeof url === 'string') location.hash = url;
  },
  pushState() {
    mutations.push(['pushState']);
  },
};
const themeMeta = {
  name: 'theme-color',
  _content: '#112233',
  get content() { return this._content; },
  set content(value) {
    mutations.push(['theme-color', value]);
    this._content = value;
  },
  getAttribute(name) {
    if (name === 'content') return this._content;
    if (name === 'name') return 'theme-color';
    return null;
  },
  setAttribute(name, value) {
    if (name === 'content') this.content = value;
  },
};
const documentElement = {
  _attrs: {},
  _className: '',
  style: new Proxy({}, {
    set(target, key, value) {
      mutations.push(['html.style', String(key), value]);
      target[key] = value;
      return true;
    },
  }),
  get className() { return this._className; },
  set className(value) {
    mutations.push(['documentElement.class', value]);
    this._className = String(value);
  },
  classList: {
    add: (...tokens) => mutations.push(['classList.add', ...tokens]),
    remove: (...tokens) => mutations.push(['classList.remove', ...tokens]),
    toggle: (...tokens) => mutations.push(['classList.toggle', ...tokens]),
  },
  getAttribute(name) { return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null; },
  setAttribute(name, value) {
    mutations.push(['documentElement', name, value]);
    this._attrs[name] = String(value);
  },
  removeAttribute(name) {
    mutations.push(['documentElement.remove', name]);
    delete this._attrs[name];
  },
};
function listenTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
  };
}
const documentListeners = listenTarget();
const windowListeners = listenTarget();
const stored = new Map();
const document = {
  ...documentListeners,
  documentElement,
  visibilityState: 'visible',
  body: {},
  querySelector(selector) {
    return String(selector).includes('theme-color') ? themeMeta : null;
  },
};
const window = {
  ...windowListeners,
  location,
  history,
  document,
  localStorage: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  },
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout,
};

const states = [];
const refs = [];
const effectSlots = [];
let cursor = 0;
let refCursor = 0;
let effectCursor = 0;
const React = {
  useState(initial) {
    const index = cursor++;
    if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
    return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
  },
  useRef(initial) {
    const index = refCursor++;
    if (!refs[index]) refs[index] = { current: initial };
    return refs[index];
  },
  useEffect(fn, deps) {
    const index = effectCursor++;
    const previous = effectSlots[index];
    const changed = !previous || deps === undefined || previous.deps === undefined
      || deps.length !== previous.deps.length
      || deps.some((dep, i) => !Object.is(dep, previous.deps[i]));
    effectSlots[index] = { fn, deps, changed, cleanup: previous?.cleanup };
  },
  useCallback: callback => callback,
  useMemo: callback => callback(),
};
function resetHarness() {
  for (const slot of effectSlots) {
    if (typeof slot?.cleanup === 'function') slot.cleanup();
  }
  states.length = 0;
  refs.length = 0;
  effectSlots.length = 0;
  cursor = refCursor = effectCursor = 0;
  mutations.length = 0;
  portals.length = 0;
  replaceStateCount = 0;
  location._hash = '#sixpack';
  themeMeta._content = '#112233';
  documentElement._attrs = {};
  documentElement._className = '';
  stored.clear();
}
function flushEffects() {
  for (const slot of effectSlots) {
    if (!slot?.changed) continue;
    if (typeof slot.cleanup === 'function') slot.cleanup();
    const cleanup = slot.fn();
    slot.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
    slot.changed = false;
  }
}
const h = (type, props, ...children) => ({ type, props: props || {}, children });
function nodes(tree, match) {
  if (!tree || typeof tree !== 'object') return [];
  const nested = Array.isArray(tree) ? tree : [tree];
  return nested.flat(Infinity).flatMap(node => {
    if (!node || typeof node !== 'object') return [];
    return [...(match(node) ? [node] : []), ...nodes(node.children, match)];
  });
}
function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object') return textOf(node.children);
  return '';
}
const pushes = [];
const portals = [];
function createPortal(node, container) {
  portals.push(container);
  return { type: 'portal', props: { container }, children: [node] };
}
const pushModule = {
  enableSixpackPush(uid, options) {
    pushes.push({ uid, options });
    return Promise.resolve('token');
  },
};
function moduleStub(named = {}) {
  return new Proxy({ __esModule: true, default: () => null, ...named }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => null;
    },
  });
}
let runnerNow;
async function compile(file, requireExtra = {}, extra = '') {
  const source = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
  const { code } = await esbuild.transform(source + extra, { loader: 'jsx', define: { 'import.meta.env.BASE_URL': '"/"' }, format: 'cjs', jsxFactory: 'h', jsxFragment: 'Fragment' });
  const module = { exports: {} };
  const sandbox = {
    module, exports: module.exports, h, Fragment: 'fragment', window, document, history, location, URL, URLSearchParams, console, navigator: {}, Date: class extends Date { static now() { return runnerNow ?? Date.now(); } },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } }, Notification: { permission: 'default' },
    require: name => requireExtra[name] || (name === 'react' ? React : name === 'react-dom' ? { createPortal } : name === './sixpackData.js' ? data : name === './exerciseMedia.js' ? exerciseMedia : name === './exerciseVideo.js' ? exerciseVideo : name === './programSync.js' ? programSync : name === './reminder.js' ? reminder : name === './workoutEquipment.js' ? workoutEquipment : name === './push.js' ? pushModule : name === './videoCache.js' ? { cacheVideos: () => Promise.resolve(), getCachedVideoBlobUrl: async () => null, isCacheableVideo: () => false } : moduleStub()),
  };
  vm.runInNewContext(code, sandbox);
  return module.exports;
}

const app = await compile('SixPackApp.jsx', { './storeBuild.js': { IS_STORE_BUILD: false, storeText: original => original } });
const embedModule = await compile('embed.jsx', { './SixPackApp.jsx': app, './push.js': pushModule });
const Embed = embedModule.SixPackEmbed;

function renderEmbed(props) {
  cursor = 0;
  refCursor = 0;
  effectCursor = 0;
  const element = Embed(props);
  return element.type(element.props);
}
function renderCard(props) {
  cursor = 0;
  refCursor = 0;
  effectCursor = 0;
  return app.default(props);
}
function homeTree(tree) {
  const home = nodes(tree, node => node.type?.name === 'HomeScreen')[0];
  assert(home, 'home screen');
  return home.type(home.props);
}
function clickLabel(tree, label) {
  const button = nodes(tree, node => (node.type === 'button' || node.type === 'a') && textOf(node) === label)[0];
  assert(button, label);
  return button;
}

test('screenFromRoute reads shell paths', () => {
  const route = value => JSON.parse(JSON.stringify(app.screenFromRoute(value)));
  assert.equal(route('').routeKind, 'home');
  assert.equal(route('track').routeKind, 'track');
  assert.equal(route('track/3').week, 3);
  assert.deepEqual(
    { screen: route('skills/planche').screen, skillId: route('skills/planche').skillId, routeKind: route('skills/planche').routeKind },
    { screen: 'learn', skillId: 'planche', routeKind: 'skills' },
  );
  assert.equal(route('day/4').day, 4);
  assert.equal(route('day/4/exercise/hands_back_tucks').exerciseId, 'hands_back_tucks');
  assert.equal(route('day/4/exercise/hands_back_tucks').returnScreen, 'day');
  assert.equal(route('learn/note/abc').noteId, 'abc');
  assert.equal(route('shuffle/exercise/v_ups').returnScreen, 'shuffle');
  assert.equal(app.routeFromState({ screen: 'track', trackWeek: 2 }), 'track/2');
  assert.equal(app.routeFromState({ screen: 'day', viewDay: 5 }), 'day/5');
  assert.equal(app.routeFromState({ screen: 'exercise', viewDay: 5, viewExerciseId: 'v_ups', exerciseReturnScreen: 'day' }), 'day/5/exercise/v_ups');
});

test('embed leaves document, theme-color and hash alone; Eat calls onNavigate(fuel)', () => {
  resetHarness();
  const routes = [];
  const targets = [];
  let tree = renderEmbed({
    uid: 'user-1',
    route: '',
    onRouteChange: route => routes.push(route),
    onNavigate: target => targets.push(target),
  });
  flushEffects();
  const home = homeTree(tree);
  const eat = clickLabel(home, 'Eat');
  assert.equal(eat.props.href, undefined);
  assert.equal(eat.type, 'button');
  eat.props.onClick();
  assert.deepEqual(targets, ['fuel']);
  clickLabel(home, 'Learn').props.onClick();
  tree = renderEmbed({
    uid: 'user-1',
    route: '',
    onRouteChange: route => routes.push(route),
    onNavigate: target => targets.push(target),
  });
  flushEffects();
  const learn = nodes(tree, node => node.type?.name === 'LearnScreen')[0];
  learn.props.onOpenSkill('planche');
  assert.deepEqual(routes, ['learn', 'skills/planche']);
  assert.equal(location.hash, '#sixpack');
  assert.equal(replaceStateCount, 0);
  assert.equal(themeMeta.content, '#112233');
  assert.equal(documentElement.getAttribute('data-theme'), null);
  assert.equal(tree.props.style.height, '100dvh');
  assert.equal(tree.props.style.maxWidth, 'none');
  assert.equal(tree.props.style.boxSizing, 'border-box');
  assert.match(tree.props.style.paddingTop, /safe-area-inset-top/);
  assert.match(tree.props.style.paddingBottom, /safe-area-inset-bottom/);
  assert.equal(tree.props.style.margin, 0);
  assert.deepEqual(mutations, []);
});

test('embed opens the screen from route without writing the hash', () => {
  resetHarness();
  const tree = renderEmbed({ uid: 'user-1', route: 'skills/planche', onRouteChange() {}, onNavigate() {} });
  flushEffects();
  assert.equal(nodes(tree, node => node.type?.name === 'LearnScreen').length, 1);
  assert.equal(nodes(tree, node => node.type?.name === 'HomeScreen').length, 0);
  resetHarness();
  const tracked = renderEmbed({ uid: 'user-1', route: 'track', onRouteChange() {}, onNavigate() {} });
  flushEffects();
  assert.equal(nodes(tracked, node => node.type?.name === 'TrackScreen').length, 1);
  assert.equal(location.hash, '#sixpack');
  assert.deepEqual(mutations, []);
});

test('shell route changes update the view and do not echo onRouteChange', () => {
  resetHarness();
  const routes = [];
  const props = { uid: 'user-1', onRouteChange: route => routes.push(route), onNavigate() {} };
  renderEmbed({ ...props, route: '' });
  flushEffects();
  renderEmbed({ ...props, route: 'shuffle' });
  flushEffects();
  const tree = renderEmbed({ ...props, route: 'shuffle' });
  assert.equal(nodes(tree, node => node.type?.name === 'ShuffleScreen').length, 1);
  assert.deepEqual(routes, []);
  assert.deepEqual(mutations, []);
});

test('legacy onSubNav host still writes the skill hash and links Eat to Fuel', () => {
  resetHarness();
  const subs = [];
  let tree = renderCard({ uid: 'user-1', onSubNav: id => subs.push(id) });
  flushEffects();
  const home = homeTree(tree);
  const eat = clickLabel(home, 'Eat');
  assert.equal(eat.type, 'a');
  assert.equal(eat.props.href, 'https://fuel-vos.web.app/');
  clickLabel(home, 'Learn').props.onClick();
  tree = renderCard({ uid: 'user-1', onSubNav: id => subs.push(id) });
  const learn = nodes(tree, node => node.type?.name === 'LearnScreen')[0];
  learn.props.onOpenSkill('planche');
  assert.deepEqual(subs, ['skills']);
  assert.equal(replaceStateCount, 1);
  assert.equal(location.hash, '#sixpack?skill=planche');
  assert.equal(documentElement.getAttribute('data-theme'), null);
});

test('standalone keeps the document theme and in-app Eat', () => {
  resetHarness();
  let tree = renderCard({ uid: 'local' });
  flushEffects();
  assert.equal(documentElement.getAttribute('data-theme'), 'sixpack');
  const home = homeTree(tree);
  const eat = clickLabel(home, 'Eat');
  assert.equal(eat.type, 'button');
  assert.equal(eat.props.href, undefined);
  eat.props.onClick();
  tree = renderCard({ uid: 'local' });
  flushEffects();
  assert.equal(nodes(tree, node => node.type?.name === 'EatScreen').length, 1);
  assert.equal(location.hash, '#sixpack');
});

test('standalone entry opens Eat in place and preserves the Fuel redirect', () => {
  resetHarness();
  const routes = [];
  const props = { uid: 'local', standaloneEat: true, onRouteChange: route => routes.push(route) };
  const home = homeTree(renderEmbed(props));
  flushEffects();
  clickLabel(home, 'Eat').props.onClick();
  assert.deepEqual(routes, ['eat']);
  const tree = renderEmbed({ ...props, route: 'eat' });
  const screen = invokeChild(nodes(tree, node => node.type?.name === 'EatScreen')[0]);
  assert.equal(nodes(screen, node => node.type === 'iframe')[0].props.src, 'https://vos-fuel.web.app/embed/eat/index.html');
  assert.equal(nodes(screen, node => node.type === 'a')[0].props.href, 'https://fuel-vos.web.app/');
});

function invokeChild(node) {
  const stateMark = states.length;
  const refMark = refs.length;
  const effectMark = effectSlots.length;
  const cursorMark = cursor;
  const refCursorMark = refCursor;
  const effectCursorMark = effectCursor;
  const tree = node.type(node.props);
  states.splice(stateMark);
  refs.splice(refMark);
  effectSlots.splice(effectMark);
  cursor = cursorMark;
  refCursor = refCursorMark;
  effectCursor = effectCursorMark;
  return tree;
}
function startShuffle(render, props) {
  let tree = render(props);
  flushEffects();
  clickLabel(homeTree(tree), 'Shuffle').props.onClick();
  tree = render(props);
  const shuffle = nodes(tree, node => node.type?.name === 'ShuffleScreen')[0];
  assert(shuffle, 'shuffle screen');
  clickLabel(invokeChild(shuffle), 'Start Workout').props.onClick();
  tree = render(props);
  const runnerEl = nodes(tree, node => node.type?.name === 'RunnerScreen')[0];
  assert(runnerEl, 'runner');
  const hookStart = cursor;
  const refStart = refCursor;
  const effectStart = effectCursor;
  const view = () => {
    cursor = hookStart;
    refCursor = refStart;
    effectCursor = effectStart;
    return runnerEl.type(runnerEl.props);
  };
  return view;
}
function runnerFrame(tree) {
  const root = tree?.type === 'portal' ? tree.children[0] : tree;
  assert.equal(root?.type, 'div');
  return root;
}

test('silent speech still releases the intro instead of hanging', () => {
  const calls = [];
  const timers = [];
  const previousSet = window.setTimeout;
  const previousClear = window.clearTimeout;
  window.setTimeout = (fn, ms) => {
    timers.push({ fn, ms });
    return timers.length;
  };
  window.clearTimeout = id => { if (timers[id - 1]) timers[id - 1].fn = null; };
  try {
    const utterance = {};
    const budget = app.speechEndBudget('Welcome to Six Pack Promise.', 1.06);
    assert.ok(budget >= 1200 && budget <= 12000);
    app.armSpeechEnd(utterance, () => calls.push('end'), 'Welcome to Six Pack Promise.', 1.06);
    assert.equal(calls.length, 0);
    assert.equal(timers.length, 1);
    assert.equal(timers[0].ms, budget);
    timers[0].fn();
    utterance.onend();
    assert.deepEqual(calls, ['end']);
  } finally {
    window.setTimeout = previousSet;
    window.clearTimeout = previousClear;
  }
});

test('embedded runner stays under the shell navigation and keeps full width', () => {
  resetHarness();
  const props = { uid: 'user-1', route: '', onRouteChange() {}, onNavigate() {} };
  const view = startShuffle(renderEmbed, props);
  const first = view();
  assert.notEqual(first.type, 'portal');
  assert.equal(portals.length, 0);
  const frame = runnerFrame(first);
  assert.equal(frame.props.style.zIndex, 40);
  assert.equal(frame.props.style.top, 'var(--sixpack-top, 0px)');
  assert.equal(frame.props.style.bottom, 'var(--sixpack-nav, 0px)');
  assert.equal(frame.props.style.left, 0);
  assert.equal(frame.props.style.right, 0);
  assert.equal(frame.props.style.width, '100%');
  assert.equal(frame.props.style.maxWidth, 'none');
  assert.doesNotMatch(frame.props.className, /z-\[100\]|inset-0/);
  const abort = nodes(frame, node => node.type === 'button' && textOf(node).includes('Abbrechen'))[0];
  assert(abort, 'Abbrechen');
  abort.props.onClick();
  const overlay = nodes(view(), node => typeof node.props?.className === 'string' && node.props.className.includes('z-20'))[0];
  assert(overlay, 'abort overlay');
  assert.match(overlay.props.className, /^absolute /);
  assert.doesNotMatch(overlay.props.className, /fixed|z-\[120\]/);
  assert.equal(nodes(overlay, node => node.props?.role === 'alertdialog').length, 1);
});

test('legacy host still portals the runner over the viewport', () => {
  resetHarness();
  const view = startShuffle(renderCard, { uid: 'local' });
  const tree = view();
  assert.equal(tree.type, 'portal');
  assert.equal(portals.length, 1);
  assert.equal(portals[0], document.body);
  const frame = runnerFrame(tree);
  assert.match(frame.props.className, /fixed inset-0 z-\[100\]/);
  assert.equal(frame.props.style.width, '100%');
  assert.equal(frame.props.style.maxWidth, 'none');
});

test('firebaseApp registers push through the shared module', async () => {
  resetHarness();
  pushes.length = 0;
  globalThis.Notification = { permission: 'granted' };
  try {
    const appHandle = { name: 'shell-app' };
    const tree = renderEmbed({ uid: 'user-1', firebaseApp: appHandle, route: '' });
    const home = homeTree(tree);
    const settingsButton = nodes(home, node => node.props?.['aria-label'] === 'Einstellungen')[0];
    assert(settingsButton, 'settings button');
    settingsButton.props.onClick();
    const settingsTree = renderEmbed({ uid: 'user-1', firebaseApp: appHandle, route: '' });
    const settings = nodes(settingsTree, node => node.type?.name === 'SettingsScreen')[0];
    const screen = settings.type(settings.props);
    await nodes(screen, node => node.props?.role === 'switch')[0].props.onClick();
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0].uid, 'user-1');
    assert.equal(pushes[0].options.firebaseApp, appHandle);
  } finally {
    delete globalThis.Notification;
  }
});

test('push.js uses the caller Firebase app and does not initialize one', async () => {
  const source = await readFile(new URL('../push.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /initializeApp\s*\(/);
  assert.match(source, /firebaseApp/);
  assert.match(source, /getMessaging/);
  const sixpackCloud = await readFile(new URL('../sixpackCloud.js', import.meta.url), 'utf8');
  assert.match(sixpackCloud, /registerSixpackPush\(uid, \{ firebaseApp: app/);
  assert.match(sixpackCloud, /initializeApp\(config\)/);
});

test.afterEach(() => {
  resetHarness();
});


test('runner keeps five seconds, compresses countdown and beeps at exercise and rest ends', async () => {
  resetHarness();
  const previous = { setTimeout: window.setTimeout, clearTimeout: window.clearTimeout,
    setInterval: window.setInterval, clearInterval: window.clearInterval };
  const timers = new Map();
  const spoken = [];
  const beeps = [];
  let tick;
  let timerId = 0;
  runnerNow = 0;
  window.setTimeout = (fn, delay) => { const id = ++timerId; timers.set(id, { fn, at: runnerNow + delay }); return id; };
  window.clearTimeout = id => timers.delete(id);
  window.setInterval = fn => { tick = fn; return 1; };
  window.clearInterval = () => {};
  window.speechSynthesis = { getVoices: () => [], cancel() {}, speak: utterance => spoken.push(utterance) };
  const parameter = { setValueAtTime() {}, linearRampToValueAtTime() {} };
  window.AudioContext = class {
    state = 'running'; currentTime = 0; destination = {};
    resume() { return Promise.resolve(); }
    createGain() { return { gain: parameter, connect() {} }; }
    createOscillator() { return { frequency: { value: 0 }, connect(target) { return target; },
      start() { beeps.push(runnerNow); }, stop() {} }; }
  };
  const workout = { items: [
    { type: 'exercise', name: 'Crunches', seconds: 1 },
    { type: 'exercise', name: 'Plank', seconds: 2, videoUrl: '/next.mp4' },
  ] };
  const props = { workout, contained: true, onFinish() {}, onBack() {} };
  try {
    const runner = await compile('SixPackApp.jsx', {}, '\nexport { RunnerScreen, primeAudio };');
    runner.primeAudio();
    const view = () => { cursor = refCursor = effectCursor = 0; return runner.RunnerScreen(props); };
    view(); flushEffects();
    states[0] = { ...states[0], running: true };
    view(); flushEffects();
    assert.deepEqual(beeps, [], 'no tone when an exercise starts');
    runnerNow = 1000; tick();
    const transition = view(); flushEffects();
    assert.deepEqual(beeps, [1000], 'end tone at the final exercise second');
    assert.doesNotMatch(textOf(transition), /00:05/, 'no visible changeover countdown');
    assert(nodes(transition, node => node.type === 'video' && node.props.src === '/next.mp4').length, 'next exercise video is visible');
    const announcement = spoken.at(-1);
    assert.equal(announcement.text, 'Plank for 2 seconds, begin in');
    assert.equal(announcement.pitch, 1);
    runnerNow = 2500; announcement.onend();
    const numbers = [...timers.values()].sort((a, b) => a.at - b.at);
    assert.equal(numbers.length, 4);
    assert.deepEqual(numbers.map(timer => timer.at), [2500, 3375, 4250, 5125]);
    for (const timer of numbers) { runnerNow = timer.at; timer.fn(); }
    assert.deepEqual(spoken.slice(-4).map(utterance => utterance.text), ['5', '4', '3', '2']);
    for (let second = 2; second <= 6; second += 1) { runnerNow = second * 1000; tick(); view(); flushEffects(); }
    assert.equal(states[0].itemIndex, 1);
    assert.equal(states[0].remaining, 2, 'next exercise starts five seconds after the end tone');
    assert.equal(spoken.at(-1).text, '1');
    assert.deepEqual(beeps, [1000], 'no extra start tone');
    for (let second = 7; second <= 8; second += 1) { runnerNow = second * 1000; tick(); view(); flushEffects(); }
    assert.deepEqual(beeps, [1000, 8000], 'last exercise also has an end tone');

    resetHarness(); timers.clear(); spoken.length = 0; beeps.length = 0; runnerNow = 0;
    props.workout = { items: [workout.items[0], { type: 'rest', name: 'Rest', seconds: 45 }, workout.items[1]] };
    view(); flushEffects();
    states[0] = { ...states[0], running: true }; view(); flushEffects();
    runnerNow = 1000; tick(); view(); flushEffects();
    assert.equal(states[0].transition, false, 'rest starts directly');
    assert.equal(spoken.at(-1).text, '45 seconds rest');
    assert.deepEqual(beeps, [1000]);
    for (let second = 2; second <= 46; second += 1) { runnerNow = second * 1000; tick(); view(); flushEffects(); }
    assert.deepEqual(spoken.slice(-4).map(utterance => utterance.text),
      ['45 seconds rest', '30 seconds left', '10 seconds left', 'Plank for 2 seconds, begin in']);
    assert.deepEqual(beeps, [1000, 46000], 'rest also ends with a tone before the next exercise announcement');
    assert.equal(states[0].transition, true);
    assert.equal(states[0].remaining, 5);

  } finally {
    resetHarness();
    Object.assign(window, previous);
    delete window.speechSynthesis;
    delete window.AudioContext;
    runnerNow = undefined;
  }
});


test('6PP header switches to Skills through the host without changing the document or hash', () => {
  resetHarness();
  const routes = [];
  const home = homeTree(renderEmbed({ uid: 'user-1', route: '', onRouteChange: route => routes.push(route) }));
  const toggle = nodes(home, node => node.type === 'button' && node.props['aria-label'] === 'Zu Skills wechseln')[0];
  assert(toggle, '6PP is a mode switch again');
  toggle.props.onClick();
  assert.deepEqual(routes, ['skills']);
  assert.equal(location.hash, '#sixpack');
  assert.deepEqual(mutations, []);
});
