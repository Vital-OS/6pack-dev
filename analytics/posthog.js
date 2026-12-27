import posthog from 'posthog-js';

const env = import.meta.env || {};
const DEFAULT_HOST = 'https://eu.i.posthog.com';

export const APP_OPENED_EVENT = 'app_opened';

export const analyticsConfig = {
  key: String(env.VITE_POSTHOG_KEY || '').trim(),
  host: String(env.VITE_POSTHOG_HOST || DEFAULT_HOST).trim(),
  enabled: false,
};
analyticsConfig.enabled = analyticsConfig.key !== '';

let initialized = false;

// Nur der initiale Standalone-Start ist Pilot-Grundlage; Hash-Routen bleiben aus.
export function isStandaloneLandingHash(hash) {
  return hash === '' || hash === '#' || hash === '#/';
}

export function initAnalytics() {
  if (!analyticsConfig.enabled || initialized || typeof window === 'undefined') return;
  try {
    posthog.init(analyticsConfig.key, {
      api_host: analyticsConfig.host,
      cookieless_mode: 'always',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_web_experiments: true,
      mask_personal_data_properties: true,
      respect_dnt: true,
    });
    initialized = true;
  } catch {
    // Analytics darf den App-Start nie blockieren.
  }
}

export function trackAppOpened() {
  if (!initialized) return;
  try {
    posthog.capture(APP_OPENED_EVENT, { app: '6pack', surface: 'standalone' });
  } catch {
    // Analytics darf die App niemals unterbrechen.
  }
}
