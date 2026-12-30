# 6Pack Cloud Functions

## Zuständigkeit und Daten

`functions/index.js` exportiert die Firebase Functions. Die reine Reminder-
Entscheidungslogik liegt in `functions/sixpackReminder.mjs`, damit sie ohne
Firebase testbar und von der lokalen Reminder-Planung wiederverwendbar ist.

Die App schreibt:

- Programmstand und Reminder-Optionen nach `users/{uid}/meta/sixpack`.
- Push-Tokens und den letzten Push-Tag nach
  `users/{uid}/meta/sixpackPush`.
- Fitness-Sessions nach `fitness/{uid}/sessions/{sessionId}`; deren `date`
  zählt für die Streak und blockiert einen Reminder am selben Tag.

Die tägliche Einstellung hat die Form
`settings.reminder = { enabled, time, streakEnabled }`. `streakEnabled` ist
standardmäßig aktiv, einschließlich bestehender Reminder-Einstellungen, und
kann in der 6Pack-Einstellungsansicht ausgeschaltet werden.

## Fälligkeit und Streak-Regel

`scheduledSixpackReminders` läuft alle fünf Minuten in `Europe/Berlin`. Ein Push
ist nur im Fünf-Minuten-Fenster ab der gespeicherten Uhrzeit fällig. Nach
erfolgreichem Versand wird der Tag in `lastReminderDate` im gemeinsamen
Push-Dokument vermerkt, damit der Reminder nicht erneut versendet wird.
Programm-Ruhetage, `lastCompletedOn` von heute oder eine heutige Fitness-Session
unterdrücken den Push.

Wenn die Streak-Warnung aktiv ist, ersetzt sie den Text der bestehenden
täglichen Erinnerung; es wird kein zweiter Push zusätzlich gesendet. Ab zwei
aufeinanderfolgenden aktiven Kalendertagen und solange heute noch offen ist,
lautet der Titel `6Pack · Streak in Gefahr`. Die Zählung folgt CoachDeck:

- abgeschlossene Programmtage zählen;
- automatisch abgeschlossene Ruhetage zählen;
- geloggte Fitness-Sessions zählen;
- der heutige Tag darf noch offen sein;
- ein fehlender vergangener Kalendertag beendet die Streak.

Die Function lädt Sessions nur für bereits fällige Erinnerungen und begrenzt
die Abfrage auf die letzten 60 Sessions bis einschließlich heute. Die lokale
Planung in `localReminderPlan.js` plant bis zu 60 Tage und ermittelt die Streak
aus dem lokal verfügbaren Programmstand. Sie versieht nur die
heutige bereits planbare Erinnerung mit dem Streak-Text; zukünftige Streaks
werden offline nicht vorweggenommen.

## Tests

- `node --test functions/sixpackReminder.test.mjs` prüft Streak, Ruhetage,
  heutige Aktivität, Opt-out, Zeitfenster und Nachrichtentext.
- `./scripts/pnpm-cloud.sh run test:reminders` prüft zusätzlich die lokale
  Reminder-Planung und die vorhandenen Reminder-Regressionen.
- `Deploy 6Pack functions` führt Reminder- und Kalenderchecks vor dem Deploy aus.

## Deploy und Fehlerbehebung

Der manuelle Actions-Workflow
`.github/workflows/calendar-functions.yml` deployt
die ganze `sixpack-calendar`-Codebase. Für diese Multi-Codebase-Konfiguration
lautet der Filter `functions:sixpack-calendar`; ein zusätzlicher Filter
`functions:scheduledSixpackReminders` wird als Function in der Default-Codebase
interpretiert und schlägt fehl.

Cloud Build installiert `functions/` unabhängig von der Web-App. Erlaubte
pnpm-Build-Scripts stehen deshalb in `functions/pnpm-workspace.yaml`. Dort sind
`protobufjs` und `@firebase/util` freigegeben. Ohne `@firebase/util` scheitert
der Cloud-Build mit `ERR_PNPM_IGNORED_BUILDS`, obwohl die GitHub-Tests grün sind.

## Verifizierter Stand vom 2026-12-30

- `6pack-dev` master: `1589c42` (`@firebase/util` Build-Freigabe).
- Reminder-Funktion und Text: `54cca9b`.
- 6Pack-Hosting-Workflow auf `1589c42`: erfolgreich, Run
  [52641946936](https://github.com/Vital-OS/6pack-dev/actions/runs/52641946936).
- Cloud Functions einschließlich `scheduledSixpackReminders`: erfolgreich,
  Run [52641949169](https://github.com/Vital-OS/6pack-dev/actions/runs/52641949169).
- Fitness pinnt den 6Pack-Stand mit `14c04a77`; Fitness Live Deploy erfolgreich,
  Run [52642063255](https://github.com/Vital-OS/fitness-dev/actions/runs/52642063255).
- `training-dev` synchronisiert den Upstream-Gitlink mit `d0d7185`.
- Der VOS-Shell-Pin wurde in diesem Release nicht geändert.

Diese Änderung liefert die Streak-in-Gefahr-Warnung im bestehenden täglichen
Reminder aus. Weitere Reminder-Arten aus dem Epic, etwa eigenständige
Wiedereinstiegs- oder Meilenstein-Nachrichten, sind nicht Teil dieses Releases.
