import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  APP_OPENED_EVENT,
  analyticsConfig,
  initAnalytics,
  isStandaloneLandingHash,
  trackAppOpened,
} from '../analytics/posthog.js';

test('ohne Browser und ohne Key bleibt der 6Pack-Pilot ein No-op', () => {
  assert.equal(analyticsConfig.enabled, false);
  assert.doesNotThrow(() => initAnalytics());
  assert.doesNotThrow(() => trackAppOpened());
});

test('nur leere Standalone-Hash sind Pilot-Startseiten', () => {
  for (const hash of ['', '#', '#/']) assert.equal(isStandaloneLandingHash(hash), true);
  for (const hash of ['#skills', '#/skills', '#sixpack', '#day/1']) {
    assert.equal(isStandaloneLandingHash(hash), false);
  }
});

test('der Pilot sendet nur das feste Basis-Event', () => {
  assert.equal(APP_OPENED_EVENT, 'app_opened');
});

test('Privacy- und Routing-Guards bleiben im Source', async () => {
  const analytics = await readFile(new URL('../analytics/posthog.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../main.jsx', import.meta.url), 'utf8');
  assert.match(analytics, /cookieless_mode: 'always'/);
  assert.match(analytics, /disable_session_recording: true/);
  assert.doesNotMatch(analytics, /posthog\.identify\s*\(/);
  assert.doesNotMatch(analytics, /autocapture:\s*true/);
  assert.doesNotMatch(analytics, /capture_pageview:\s*true/);
  assert.match(main, /!isNativeApp && isStandaloneLandingHash/);
});
