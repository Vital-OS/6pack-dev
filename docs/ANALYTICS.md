# 6Pack PostHog-Pilot

## Umfang

Der Pilot ist zusätzlich zu Fuel/Shell und bewusst auf die initiale Standalone-
Startseite beschränkt. Er sendet nur `app_opened` mit den festen Properties
`app=6pack` und `surface=standalone`.

- Kein `identify()` und keine UID, kein Route-, Workout-, Prompt- oder Content-Tracking.
- Keine Shell-Einbettung, keine native App und keine Hash-Route.
- Cookieless-Modus, kein Autocapture, keine Pageviews/Pageleave, kein Session
  Recording, keine Surveys und keine Web Experiments.
- Ohne `VITE_POSTHOG_KEY` initialisiert die App nichts und sendet keinen Request.

## Konfiguration

- `VITE_POSTHOG_KEY`: Project API Token des EU-PostHog-Projekts.
- `VITE_POSTHOG_HOST`: optional, Default `https://eu.i.posthog.com`.
- Die Build-Workflows reichen den Key aus der Actions-Variable oder dem Secret
  `VITE_POSTHOG_KEY` an den Build weiter.

Vor einem Live-Deploy bleiben die Owner-Entscheide zu Consent/Datenschutz und
die Cookieless-Einstellung im PostHog-Projekt ausdrücklich offen. Ein grüner Build
ist kein Funktionstest und kein Consent-Nachweis.

## Prüfung

```sh
pnpm run test:analytics
VITE_POSTHOG_KEY=dummy-posthog-key pnpm run build
```

Der Dummy-Key dient nur dem Bundle-Test. Ein echter Event-Nachweis erfolgt erst
nach einem separaten, freigegebenen Deploy im Browser und in PostHog Activity.
