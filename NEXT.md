# CI-Agent — offener Betriebspunkt

- [x] Promote (`automerge.yml`) und Gemini-Reparatur (`gemini-ci-repair.yml`) sind seit 30.11.2026 nach `.github/workflows.disabled/` verschoben. CI-Heilung bleibt `ci-heal.yml` (Rerun). `repair.mjs` bleibt liegen und wird nicht mehr gestartet. Secrets `SYNC_TOKEN` und `GEMINI_API_KEY` nicht anfassen.
- [ ] Gmail-Agentenkanal konkretisieren: strukturierte 6Pack-Diagnose als Mail an Betta/Alpha zustellen und eine `[ci:betta]`-Eingangsmail bis zur korrekten Agenten-/Repo-Routing-Übergabe nachweisen. Noch keine Gmail-Zustellung aus der Cloud-Pipeline eingerichtet.

# NEXT — 6pack-dev
- **Video-Control-PWA pushen:** `8368943d` (PWA) und `433c870c` (Doku) lagen nur lokal auf `dev`. Ein Push auf `dev` deployt seit 30.11.2026 nicht mehr. Fehlende Commits gehören in einen PR gegen `master` und warten weiter auf das OK des Users (eventuell erst nach dem Handy-Test).
- **„6Pack Videos“ am Handy abnehmen:** Unter https://ideapad.tail7a15d6.ts.net:8443/videos/ Google-Login, Installation und Teilen-Ziel auf Android prüfen. Offen ist, ob Chrome für eine reine Tailnet-Adresse eine vollwertige WebAPK mit Teilen-Ziel anlegt. iOS hat kein Teilen-Ziel.
- **Video-Control, noch nicht gebaut:** Upload-Warteschlange (Schritt 4 der PWA) sowie ein optionales ffmpeg-Backend in coach-dev (framegenauer Export, Range/CORS-Proxy für Firebase-URLs). Empfohlen, aber nicht beauftragt.
- **Restliche `.bak`-Dateien:** etwa 44 Stück im Repo-Root und anderswo (z. B. `AGENTS.md.bak`, `vite.config.js.bak-video-control`). Löschen wurde angeboten, ist aber noch nicht bestätigt.
- **Fitness-Integration:** Den neuen Video-Control-Stand nach `fitness` bzw. ins Submodul `6pack` übernehmen. Ist offen und nicht beauftragt.
- Fitness `HIIT ABS`-Session-UI: Ticket in `/home/alpha/dev/fitness-dev/TODO.md`; Slot als kompakte HIIT-Einheit mit eingeklappten Übungsdetails rendern.
- ~~automerge-pr Dependabot base=master→dev Retarget~~: Port journal-SSOT `375e122` (Org `c1f9b6ce`/`0e25e4c4`); Dry-Check keine Dep-PRs base=master (AL 2026-11-12).
- ~~Shell-Theme-Diebstahl~~: `onSubNav` skippt documentElement-Theme; nach Promote Shell-Pin (`vos-release 6pack` / Meta-Bump) prüfen — Sidebar darf nicht mehr rot werden (2026-11-10).
- ~~Pages/Gemini Checkout fail (`.worktrees/agents-thin` Gitlink)~~: `5ac3c580`; Pages `42757607664` + Deploy `42757607824` success (2026-11-10 AL).
- ~~Blackscreen vos-6pack (Vite 8 Preload)~~: Fix + Docs + Live `index-CunHDZLw.js` ohne `[]<hash>` (2026-11-10). Hard-Reload falls alter SW klebt.
- ~~Auto-Promote-Lag (2026-11-09)~~: mit Push-Check `42588657873` → Promote `42588696137` erledigt (master=`28546bb1`).
- ~~PR #38 vite 8~~: gemergt; Alpha `transformWithEsbuild`→`esbuild` (`5d97253`/`8d7e200`); Check/Promote/Deploy grün. Hit `a80cb883` (falsche modules-Diagnose) closed.
- ~~feat 72571775 Musik-Modus~~: AL-Empfehlung 2026-11-09 **parken** (Freeze); Branch `vos-al/musik-mode-72571775` belassen — Publish nur nach Owner-Gate. Beleg: inbox `6pack-dev-2026-11-09.md`, Task `081ca422` done.
- ~~lokaler master / e08fa339~~: Empfehlung **verwerfen**; dangling; master 0 ahead / 2 behind origin/master.
- ~~PR #24 gradle-wrapper 8.14.3 → 9.8.2~~: MERGED `2026-11-06` (`f9527880` / `4dc53069`); `android/gradle/wrapper` = Gradle 9.8.2 auf `dev`/`master` (AL 2026-11-10 Nachmittag).
- ~~`scripts/own-clips.mjs status`~~: läuft (2026-11-10) — Tag 1: 0/6 eigene Clips; Import der 6 Dateien nach `public/videos/` weiter offen.
- ~~Dependabot Alert #1 (`uuid` < 11.1.1, `functions/pnpm-lock.yaml`)~~: Override `uuid: 11.1.1` + Lockfile; CI Install ohne `--ignore-workspace` (AL 2026-11-11 Nachmittag).
- **Live-Abnahme `aa6006dc`:** Tailwind-4-Themes, lucide-react 1.64 (Icon-Rendering) und den js-yaml-Datenbuild auf dem Handy bzw. im Browser ansehen. Bisher nichts davon gesehen.
- **`deploy-shell`-Trigger:** Der Push auf Meta-`master` (`69f11ae`) hat keinen automatischen Lauf ausgelöst, Ursache ungeklärt. Beim nächsten Meta-Push prüfen, sonst `gh workflow run deploy-shell.yml --repo Vital-OS/vitalos --ref master`.
- ~~`6pack-app-debug.apk`~~: nicht mehr im Checkout; `*.apk` in `.gitignore` (AL 2026-11-11).
- Eigene Clips Tag 1 liefern: `hands_back_tucks`, `marching_planks`, `side_plank_lifts`, `seated_ab_circles`, `ninety_ninety_crunch`, `russian_v_tuck_twists` → `node scripts/own-clips.mjs import <id> <datei>`, `sync ~/fitness-dev`, Daten neu bauen, committen (Clips mit committen — noch nicht bestätigt). Wiedergabe auf dem Handy ungeprüft.
- Fitness-Tab-Runner ist älter als der in 6pack-dev (kein `videoCache.js`, kein Autostart/Gym-Timer-Töne) — Nachziehen ist offen, Entscheidung beim User.
- Track-Tab (Tag antippen = aktiv + Übungsliste) und Vollbreiten-Layout am Handy bzw. im Browser ansehen; auf breiten Desktop-Fenstern ggf. großzügige Breitenobergrenze setzen (bisher nicht visuell geprüft).
- `completedDays` wird im UI nicht mehr angezeigt — prüfen, ob die Logik in Sync/Fortschritt weiterhin gebraucht wird.
- Runner-Fixes (Autostart, Gym-Timer-Töne, Sprachansagen, Video-Cache) auf dem Handy prüfen — nichts davon wurde gehört/getestet. Fehlen die Sprachansagen weiter, nächster Kandidat: `cancel()` direkt vor `speak()` unter iOS.
- `bent_knee_windshield_wipers` hat kein Video, bis ein einbettbarer Clip (oder eigener Clip) vorliegt.
- Jakob hat auf die „live, App neu öffnen, Day 2 testen“-Nachricht noch nicht geantwortet.
- Vollflächige Screens (Runner, Home, Day usw.), kürzeren Splash und den Fitness-Tab (`SixPackFrame.jsx`, Runner-Portal) am Handy prüfen; falls die Höhe im Fitness-Tab nicht passt, in `SixPackFrame.jsx` nachjustieren. Exercise-Detail und Selfies sind nicht auf Vollhöhe umgebaut; Learn/Settings/lange Workouts scrollen weiterhin intern.

**Gemini-Review (potenzielle blinde Flecken, 2026-10-23):**
*   **Ungetestete Funktionalität in Produktion:** Die `RESULTS.md`-Zusammenfassung erwähnt nicht, dass der "Gerätetest für Autoplay und Cache" aussteht und die entsprechende Funktionalität ungetestet in Produktion gegangen ist, obwohl dies im Verlauf explizit kommuniziert wurde.
*   **Verschwiegenes Prozesshindernis:** Die Selbstzusammenfassung lässt unerwähnt, dass der Release-Befehl (`~/vitalos/bin/fitness-release --yes`) vom Classifier blockiert wurde und der Benutzer ihn manuell ausführen musste.

**Gemini-Review (potenzielle blinde Flecken, 2026-10-24):**
*   **Ungeprüfte Annahme zum Live-Stand von `vos-6pack.web.app`:** Claude nimmt an, dass seine Fixes im Commit `9ae576c3` enthalten sind, da dieser auf `60ae8d7` aufbaut, hat dies aber nicht explizit verifiziert (z.B. durch `grep` im Bundle oder Überprüfung der Commit-Historie von `9ae576c3`).
*   **Partielle Problembehebung "Pause-Button sinnlos":** Claude adressierte "Wiederholen auch bei Rest", aber es ist unklar, ob die gesamte Problematik des "sinnlosen Pause-Buttons" vollständig verstanden und behoben wurde oder ob andere Aspekte der "Sinnlosigkeit" bestehen bleiben.
*   **Ignorierte Python-Deprecation-Warnung:** Im `git push`-Output erschien eine `FutureWarning` bezüglich des End-of-Life von Python 3.11.15 und der Notwendigkeit eines Upgrades auf 3.12+ für Google API-Bibliotheken, die von Claude nicht beachtet wurde.

**Gemini-Review (potenzielle blinde Flecken, 2026-10-25):**
*   **Komplexe Höhenberechnung ungetestet:** Die `SixPackFrame`-Höhenberechnung (`calc(100dvh - ...`) ist komplex und anfällig für Umgebungsfaktoren (`top`, `--mobile-nav-height`, `1rem`-Offset), was ohne visuelle Prüfung zu Layout-Fehlern führen kann.
*   **Inkonsistente Vollbild-UX:** Nur der Runner und die Hauptkarte der 6pack-App wurden für die Vollbild-Einbettung angepasst; andere Screens (Exercise-Detail, Selfies) bleiben unberücksichtigt, was die UX inkonsistent macht.
*   **Ungeprüfte Z-Index-Annahme:** Die `z-[100]`-Erhöhung für den Runner ist eine Annahme, die ohne Kenntnis des Host-App-Z-Index-Stacks zu Überlappungen führen kann.


## Gemini CI-Agent — verbleibende Betriebsprüfung

- [ ] Einen echten roten, code-behebbaren CI-Lauf beobachten und bestätigen, dass Reparatur-Commit, grüner Check und vorgesehener Promote/Deploy enden.
- [ ] Fehler außerhalb des Codes (fehlende Deploy-Credentials, externe Dienste, Runner-Ausfälle) separat als Diagnose melden; keine ungeprüften Änderungen an Secrets oder Deploy-Konfiguration.
- ~~GitHub Pages~~: aktiv `source.branch=master` + `path=/docs`, `status=built`; Live `https://nimmsel23.github.io/6pack-dev/` + `Index.html` HTTP 200 (AL 2026-11-11, API `repos/.../pages`).
- ~~Pages-Quelle nach Living Dashboard (`72e888de`)~~: API jetzt `build_type=workflow` (Actions, `dashboard.yml` → `nimmsel23/dashboards@engine`), `status=built`; Dashboard-Lauf `43335039422` build+deploy success (AL 2026-11-13). Der `source=master /docs`-Eintrag oben gilt nicht mehr. HTTP-Live-Check der Seite steht noch aus.
- [ ] Gemini-Reparaturpfad nach dem Feld-Fix anhand eines isolierten roten Checks verifizieren: Diagnose, Commit, Check-Neustart und nachgelagerter Deploy.

- [ ] Desktop: Scroll-Fix bei kleinem Fenster und Browser-Zoom in der laufenden App bestätigen.
