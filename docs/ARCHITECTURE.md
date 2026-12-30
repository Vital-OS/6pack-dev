# 6Pack Architektur

Diese Seite ist der Einstieg in die technische Architektur des Repos. Sie
verweist auf die Detaildokumente, damit Zuständigkeiten und Releasewege an einer
Stelle auffindbar bleiben.

## Oberfläche und Hosts

- `SixPackApp.jsx` enthält die gemeinsame 6Pack-Oberfläche und die Einstellungen.
- `embed.jsx` ist der Einstieg für eingebettete Hosts. Fitness importiert die
  gemeinsame Oberfläche direkt; es gibt keine zweite 6Pack-UI-Kopie.
- `sixpackCloud.js` speichert den Programmstand unter
  `users/{uid}/meta/sixpack` und registriert Push-Geräte im Dokument
  `users/{uid}/meta/sixpackPush`.
- `reminder.js` normalisiert Reminder-Einstellungen. `localReminderPlan.js`
  plant native lokale Erinnerungen auf dem Gerät.
- `functions/sixpackReminder.mjs` enthält die reine Reminder-Entscheidungs- und
  Textlogik, die von Cloud Functions und lokalen Tests geteilt wird.

## Push-Erinnerungen

Die App speichert die tägliche Reminder-Einstellung und registriert das Gerät.
Die geplante Function `scheduledSixpackReminders` prüft alle fünf Minuten, ob
für ein Gerät eine Erinnerung fällig ist. Sie verwendet dieselbe fachliche
Entscheidungslogik wie die Tests. Die Datenwege, Regeln, Tests und der verifizierte
Release stehen in [Cloud Functions](CLOUD-FUNCTIONS.md).

## Firebase und Releases

Projektalias, Hosting-Sites, Functions-Codebase und Zuständigkeit der
Konfigurationsdateien stehen in [Firebase](FIREBASE.md). Der VOS-Shell-Pin ist
ein separater Release-Schritt; ein Standalone-Deploy aktualisiert ihn nicht.

