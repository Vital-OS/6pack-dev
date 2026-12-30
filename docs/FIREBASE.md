# Firebase in 6Pack

## Projekt und Ziele

[`.firebaserc`](../.firebaserc) setzt `fitness-aos` als Standardprojekt und
ordnet die Hosting-Targets `sixpack` und `skills` den Sites `vos-6pack` und
`vos-skills` zu.

[`firebase.json`](../firebase.json) ist die deploybare Konfiguration dieses
Repos:

- Hosting-Target `sixpack` veröffentlicht `dist` auf `vos-6pack.web.app`.
- Die Functions-Quelle ist `functions/`; ihre Codebase heißt
  `sixpack-calendar` und verwendet Node.js 22.
- Ein Deploy der Codebase `sixpack-calendar` veröffentlicht alle dort
  exportierten Functions, darunter `scheduledSixpackReminders` und die
  Kalender-Functions.

## Veröffentlichungswege

- Push auf `master` startet
  [deploy.yml](../.github/workflows/deploy.yml); dieser Workflow baut und
  veröffentlicht die Standalone-6Pack-Site.
- [calendar-functions.yml](../.github/workflows/calendar-functions.yml) wird
  manuell gestartet. Er testet die Kalender- und Reminder-Logik und deployt mit
  `firebase deploy --only functions:sixpack-calendar`.
- Fitness hat einen eigenen Live-Deploy. Der Shell-Pin im VitalOS-Meta-Repo ist
  ein weiterer, unabhängiger Schritt.

Details zur Reminder-Function und deren aktuellem Release stehen in
[CLOUD-FUNCTIONS.md](CLOUD-FUNCTIONS.md).

