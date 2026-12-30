# 6Pack — Arbeitsanleitung für Agents

**Simplicity (Owner 2026-11-11):** So simpel wie möglich. Ausnahme nur `vitalos/prod`. CI-Spine (seit 30.11.2026, trunk-basiert): Check auf PR und auf `master` → Org-Bot mergt bei Grün → Deploy.

## Zuständigkeit und Checkouts

Dieses Repo ist die Source of Truth für die gemeinsame 6Pack-Oberfläche.
Der Code liegt überwiegend im Repo-Root; es gibt keinen `src/`-Ordner.

| Checkout | Rolle |
| --- | --- |
| `~/6pack-dev`, Branch `master` | Standalone-Entwicklung und gemeinsame UI; Agenten-PRs (`codex/` …) direkt gegen `master` |
| `~/fitness-dev/6pack`, Branch `fitness` | Direkt importiertes Git-Submodule für den Fitness-Build |
| `~/fitness-dev/.worktrees/antigravity` | Fitness-Arbeitsbaum; dessen `.agents/AGENTS.md` beachten |
| `~/vitalos/6pack-app`, Branch `vitalos` | Separater Production-Release-Checkout |

Vor Änderungen `git status -sb`, `git worktree list`, Branches und Gitlinks prüfen.
Vorhandene Arbeitsstände lesen, bevor ein weiterer Branch oder Worktree entsteht.
Die früheren Photo-Auth-/Local-Sync-/Cloud-Sync-Arbeiten wurden am 2026-10-17
zusammengeführt. Sie sind keine parallel weiterzuentwickelnden Lösungen.
Fremde Änderungen und persönliche Daten erhalten.

## Wo gehört eine Änderung hin?

| Datei/Bereich | Aufgabe |
| --- | --- |
| `main.jsx` | Standalone-Einstieg und Login-/Workout-Sync-Anzeige (`vos-6pack.web.app`) |
| `embed.jsx` | VitalOS-Shell-Einstieg `SixPackEmbed` (Route, Eat → `onNavigate('fuel')`, kein document/hash) |
| `push.js` | 6Pack-Push auf einer bestehenden Firebase-App; Standalone nutzt dasselbe Modul |
| `SixPackPromiseCard.jsx` | Stabiler Export-Einstieg für Fitness; kein zweiter App-Code |
| `SixPackApp.jsx` | Screens, Programm, Workout-Runner, Audio und Navigation |
| `ExerciseDetailScreen.jsx`, `ExerciseMuscles.jsx` | Gemeinsame Übungsdetails vor dem Workout und aus Learn |
| `exerciseMedia.js`, `catalogContent.mjs` | Gemeinsame Medien-Auflösung und KB-Anreicherung beider Generatoren |
| `exerciseVideo.js` | Prüfung, Pfad und Vorrang eigener Übungsvideos (ohne Firebase) |
| `exerciseVideoCloud.js` | Resumable Upload und Firestore-Abo auf der bestehenden Firebase-App |
| `ExerciseVideoUpload.jsx` | Kamera- oder Galerie-Aufnahme an der Übung |
| `ExerciseClipEditor.jsx` | Vollbild-Ausschnitt vor dem Upload (Start, Ende, Clip abspielen) |
| `exerciseClipCut.js` | Paket-Kopie des bestätigten Clips, ohne Neukodierung |
| `SelfiesScreen.jsx` | Login und Account-Grenze der Foto-Oberfläche |
| `photoAuth.js` | Bestehenden Firebase-Login nutzen; Google/E-Mail, Logout |
| `SelfiesGallery.jsx` | Kamera, Mehrfachauswahl, Offline-Queue und expliziter Altbestand-Import |
| `PrivatePhoto.jsx` | Geschützter Bildabruf, Blob-URL und deren Aufräumen |
| `selfieCloud.js` | Normaler Foto-Sync nach Firestore und JPEG-Aufbereitung |
| `photoClient.mjs` | Authentifizierter Import vorhandener Server-Fotos; kein normaler Sync-Transport |
| `sixpackCloud.js`, `workoutDoc.js` | Firebase-Login, Workout-Outbox, Programmspeicher und Push-Anbindung; gemeinsames Session-Format |
| `firebaseConfig.js` | Gemeinsame öffentliche Firebase-Web-Konfiguration; keine Admin-Zugangsdaten |
| `catalog/`, `build-data.mjs` | Datenquelle und Generator für die Standalone-App |
| `sixpack.css`, `styles.css` | Gemeinsames Theme bzw. Standalone-Styles |
| `mini-app.json` | Splash-/Service-Worker-Konfiguration |

VitalOS bindet das Submodule `6pack-app` über `embed.jsx` ein. Fitness
importiert die Oberfläche direkt. Keine zweite UI-Kopie anlegen.
`publish-fitness.mjs` kopiert nur drei alte Einstieg-/Style-Dateien und ist
**kein vollständiger Integrationsweg** für die heutige App.

## Finaler Foto-Sync-Vertrag

- Ein Login, eine Galerie, ein normales Speicherziel: Firebase Auth + Firestore.
- Pfad: `sixpackSelfies/{uid}/photos/{photoId}` im Projekt `fitness-aos`.
  Nur der Eigentümer hat Zugriff; Coach-Rechte erlauben keine fremden Selfies.
- Die Firebase-Instanz des Hosts wiederverwenden. Kein zweites Firebase-Projekt,
  keine zusätzliche Login-Instanz. `local` und UID-Header sind keine Anmeldung.
- ID-Token nur als Bearer-Header, nie in Bild-URLs. Konto-Wechsel muss Galerie
  und laufenden Sync des vorherigen Kontos beenden. Keine privaten Bilder im SW-Cache.
- JPEG-Sync-Kopie: längste Kante höchstens 1600 px, Data-URL höchstens 700000 Zeichen.
  Originale bleiben erhalten. Nicht decodierbare HEIC-Dateien als Fehler melden.
- Vor Upload in `fitness-sixpack-selfies-pending-v2:<uid>` sichern; erst nach
  Cloud-Bestätigung entfernen. Stabile IDs für Wiederholungen verwenden.
  Speicher-/Auth-/Netzfehler dürfen keinen falschen Speichererfolg anzeigen.
- Der normale Sync benötigt weder Laptop, Funnel noch einen eigenen Foto-Dienst.
  Kein stiller Fallback auf die lokale API.
- Server-Altbestand nur explizit und mit demselben angemeldeten Konto importieren.
  Datum erhalten, stabile Import-IDs verwenden, Originale nicht löschen.
  Unzugeordnete `local`-/v1-Daten nicht automatisch einem Konto zuordnen.

Die geschützte Archiv-API gehört zu Fitness Python:
`fitness/api/routers/sixpack_photos.py`, Routen `api/sixpack/photos` und
`api/sixpack-photos/{uid}/{filename}`. Node verwendet ausschließlich seinen
allgemeinen `/api/*`-Proxy. Keine eigenen Node-Fotorouten oder Pfadumschreibungen.

Firestore-Rules/Indexes haben ihre einzige deploybare Source of Truth in
`~/vitalos/firestore.rules` und `~/vitalos/firestore.indexes.json`.
Neue Rules vor einem davon abhängigen Client veröffentlichen; der erlaubte
Production-Weg ist VitalOS-CI (`deploy-firestore-rules.yml`), kein direkter Agent-Deploy.
`firestore.exercise-videos.rules` ist nur das Fragment für `exerciseVideos` und
ersetzt dieses Ruleset nicht. Gleiches gilt für Storage: SSOT ist
`~/vitalos/storage.rules`, `storage.exercise-videos.rules` hier ist nur das
Fragment für die Tests. Beide Rulesets deployt VitalOS-CI automatisch nach
grünem Product-Check auf master (inkl. Emulator-Test). Dieses Repo deployt
nie Rules (Storage- und Firestore-Rules gelten projektweit für fitness-aos).

## Build, Tests und generierte Dateien

Paketmanager: **pnpm 12** (CI installiert die aktuelle Version der Major-Linie;
kein exakter Patch-Pin im Repo). In Cloud-Dev-Sitzungen Befehle über
`./scripts/pnpm-cloud.sh` starten. Der Wrapper verwendet beschreibbare
XDG-Verzeichnisse und fällt bei gesperrten Host-Pfaden auf ignorierte
Workspace-Verzeichnisse zurück.

```sh
node build-data.mjs
node scripts/test-exercise-details.mjs
node scripts/test-selfie-cloud.mjs
./scripts/pnpm-cloud.sh run build
./scripts/pnpm-cloud.sh run vendor:check
```

Bei Auth-/Rules-Änderungen zusätzlich `scripts/test-selfie-emulator.mjs` gegen
isoliertes Projekt `demo-sixpack` und einen lokalen Firestore-Emulator ausführen;
die echten VitalOS-Rules laden. Keine persönlichen Fotos für Tests verwenden.
Bei Fitness-Integration zusätzlich die Galerie-/API-Tests und beide Fitness-
Build-Modi prüfen; Details in `~/fitness-dev/docs/6pack-integration.md`.

`sixpackData.generated.js` wird erzeugt, nicht manuell editiert. Fitness erzeugt
seine Daten mit `scripts/build-sixpack-data.mjs` aus der eigenen KB.
`dist/` und `node_modules/` sind keine Source-Dateien.

`scripts/mini-app-shell/` ist vendored. Änderungen zuerst in
`~/vitalos/packages/mini-app-shell` machen, dann mit dessen CLI aktualisieren.
Vite-`base` bleibt `./`; API-Aufrufe bleiben relativ. Interaktive/lang laufende
Dev-Prozesse über `aos-kitty-launch` starten.

Vite 8 (Rolldown): `vite.config.js` enthält `fixRolldownPreloadMarker`. Rolldown
hängt sonst an `__VITE_PRELOAD__` einen Hash; Vite ersetzt nur die Marke und
lässt `[]<hash>` im Bundle (SyntaxError → Blackscreen auf `vos-6pack.web.app`).
Plugin nicht entfernen, solange Capacitor-Lazy-`import('./web')` im Web-Build landet.

## Git, Integration und Veröffentlichung

- Aufgaben in `TODO.md`, Ergebnisse mit Datum in `RESULTS.md` festhalten.
- **Jede Änderung und Erweiterung im Repo dokumentieren.** Die Übersicht und
  Zuständigkeiten stehen in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md);
  Firebase-Ziele in [`docs/FIREBASE.md`](docs/FIREBASE.md), Details zu Cloud
  Functions in [`docs/CLOUD-FUNCTIONS.md`](docs/CLOUD-FUNCTIONS.md). Verhalten,
  Datenverträge und Release-Schritte in der jeweils zuständigen Doku im selben
  Commit aktualisieren; keine bloßen Commit- oder Session-Notizen als Ersatz.
- Abgeschlossene Änderungen scoped committen; Push-/Merge-Freigabe der Session beachten.
- Bei freigegebenem Push: PR gegen `master` (Agenten-Branch `codex/` …). Der
  Org-Bot mergt bei grünem Check. Anschließend den Stand im
  `fitness`-Integrationsbranch übernehmen und **vor** dem Fitness-Gitlink pushen.
  Dann den Fitness-Gitlink scoped committen und in `fitness-dev` auf `master` integrieren.
  Divergierende Branches prüfen; kein Reset oder Force-Push als Abkürzung.
- Ein PR gegen `master` erzeugt einen **24h-Preview-Channel**. Der Live-Deploy
  läuft beim Push auf `master`. Maßgeblich ist `.github/workflows/deploy.yml`.
- Fitness-`dev`-Push baut lokal und aktualisiert bei Backend-Änderungen Staging
  (`fitness-preview.service`, Port 8100); außerdem gibt es Fitness-Preview-CI.
- Production über den ausdrücklich freigegebenen VOS-Release-Workflow.
  Kein automatischer Merge nach `vitalos`, kein Meta-Repo-Push als Nebenwirkung.
- Nach Push/Deploy tatsächlichen CI-Ausgang und relevante HTTP-Routen prüfen.
  Build-Erfolg ersetzt keinen angemeldeten Geräte-/Kamera-Test.

Runner-Anforderungen (englische Ansagen, Intro, 30s/10s-Cues, Wake Lock,
Musik-Mischung und Finisher) stehen ergänzend in `CLAUDE.md` und bleiben erhalten.

<!-- release-weg:start -->
## Release-Weg und Branches (6Pack)

Stand 2026-11-30. Entscheid: `nimmsel23/vos` `org/DECISIONS/2026-11-30-trunk-based-dev-repos.md` (PR nimmsel23/vos#187).

**`master`** ist der einzige Hauptbranch (+ Shell-Pin auf `origin/master`).

| Branch | Rolle |
|---|---|
| `master` | **Standalone-Prod** (Hosting-Target `sixpack` = vos-6pack.web.app). Check auf `push` und auf `pull_request`. Live-Deploy nur per CI bei Push auf `master`. |
| `codex/` `vibe/` `claude/` `research/` `orch/` | Agenten-Arbeit. PR direkt gegen `master`. Der Org-Bot mergt, sobald die Checks grün sind. |
| `dev` | Bestehender Branch bleibt liegen. Nicht löschen, nicht neu anlegen, kein Promote mehr. |
| `vitalos` | **Legacy** (darf remote noch existieren) — kein Pin-Ziel mehr. |

- Release: PR gegen `master`. Preview nur als PR-Kanal (24h). Der feste Kanal `dev` entfällt. `automerge.yml` und `automerge-pr.yml` sind nach `.github/workflows.disabled/` verschoben.
- Shell: `vos-release` / `vos-ship` pinnt `origin/master` (detached im `*-app`) und bumpt den Meta-Pointer → `deploy-shell.yml`. Vorher `vos-overview`.
- `.gitmodules` im Meta-Repo: `branch = master`. Kein Auto-Vorspulen eines App-Branches `vitalos` mehr.
- Parallel-Branches/Worktrees nur mit Owner-Ausnahme.
- Default-Branch des Repos ist `master`; die Workflows auf `master` bestimmen das Live-Verhalten.
<!-- release-weg:end -->

## Gemeinsame Skills-Quelle (2026-11-26)

Skills-Produktcode wird unter skills/ in diesem Repo gepflegt. Root CoreSkills.jsx ist der gemeinsame Host-Einstieg; embed.jsx bleibt SixPackEmbed. `pnpm run build:skills` erzeugt dist-skills/, `pnpm run test:skills` prüft Skills. Datenverträge unverändert; Migration und verbleibende Host-Umstellungen: skills/MIGRATION.md.

## Commit-Nachrichten für das VOS-Changelog

- Formuliere den Titel so, dass Nutzer die sichtbare Änderung ohne Commit-Diff verstehen. Nenne die betroffene Ansicht oder Aktion und das konkrete Ergebnis, etwa `fix(workout): Trainingsentwurf nach Reload wiederherstellen`.
- Verwende `feat` für neue Funktionen und `fix` für Fehlerkorrekturen. Kennzeichne reine Technik- oder Doku-Änderungen entsprechend, damit sie aus dem Changelog herausgefiltert werden können.
- Prüfe bei einem Squash den endgültigen Commit-Titel auf `master`. Der Changelog übernimmt die Titel der dort veröffentlichten Änderungen.
