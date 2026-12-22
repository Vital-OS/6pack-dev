# TODO — 6pack-dev

- [x] 2026-11-27: Lokales Video-Control-Panel mit Anmeldung, Live-Liste, Vorschau, Diagnose, Freigabe und eigenem Upload/Entfernen. Start: `pnpm run video-control`, dann http://localhost:5173/video-control.html.

- [x] 2026-11-27: Video-Control als PWA „6Pack Videos“ (Manifest, SW, Android-Teilen-Ziel, Touch-Editor am Handy), im Tailnet unter https://ideapad.tail7a15d6.ts.net:8443/videos/. Details: `VIDEOUPLOAD.md`.
- [x] 2026-11-28: Firebase Auth: `ideapad.tail7a15d6.ts.net` als autorisierte Domain eingetragen.
- [ ] Video-PWA auf dem Android-Gerät abnehmen: Google-Login, Installation, Teilen-Ziel.
- [x] 2026-11-27: Video-Control-Schnittfenster `video-control/ProClipEditor.jsx` (NLE-Stil): Filmstreifen mit Vorschaubildern, Zoom bis auf Einzelframes, Lineal mit Timecode, framegenau über Container-Zeitstempel (VFR), J/K/L, ←/→ Frame, I/O, Bereich/Loop. Gilt für „Ausschnitt bearbeiten“ und den Upload im Panel; die App behält den Touch-Editor.
- [ ] Upload-Schnitt (`exerciseClipCut.js`) kopiert Pakete und weitet auf Keyframes aus; framegenau ist danach nur der Abspielbereich. Frame-exakter Datei-Schnitt bräuchte Neukodierung.
- [ ] Prüfen, ob Firebase-Download-URLs CORS/Range für mediabunny liefern; sonst fällt das Schnittfenster auf fps-Raster und Seek-Vorschaubilder zurück.

- [x] 2026-11-27: Clip-Schnitt in Web Worker verlagert; sofort abbrechbar, animierter Status mit Prozent für Verarbeitung/Upload/Speichern.
- [ ] Persistente Video-Outbox und Hintergrund-Upload mit Benachrichtigung prüfen; bisher App geöffnet lassen.

- [x] 2026-11-26: Trainingsvideo bis 1 GiB einmal wählen, in mehreren Übungen wiederverwenden, Zeitfelder und Dateiauswahl; kein Original-Upload-Fallback. Quelle nur im Sitzungsspeicher, beim Kontowechsel verworfen.
- [ ] iPhone: große MOV-/HEVC-Quelle, mehrere Clips für verschiedene Übungen und Drive über den System-Dateidialog prüfen. 1 GiB ist eine Auswahlgrenze, keine Gerätegarantie.

- [ ] **ELD-35 Stimme:** austauschbare Sprachausgabe, Auswahl und Budget durch Daniel. Keine Umsetzung, bis der Auftrag die Stimme einschließt. Quelle: [ELD-35](https://linear.app/eldanioo/issue/ELD-35). Sichtbar über [Issue #52](https://github.com/Vital-OS/6pack-dev/issues/52).
- [x] 2026-11-21: Vor dem Upload eines Übungsvideos den Clip im Vollbild wählen (Anfang, Ende, abspielen). Hochgeladen wird ausschließlich der geschnittene, stumme Clip; ohne erfolgreichen Schnitt wird abgebrochen.
- [ ] Coach-Freigabe eigener Übungsvideos (`status: approved`) braucht eine UI; Rules erlauben sie über `isCoach()`.
- [ ] Geräteprüfung iPhone (Safari, PWA, VitalOS-iframe): Neuverpacken ohne Ton bei ganzer HEVC-MOV, Ersetzen und Entfernen.
- [ ] Geräteprüfung iPhone (Safari, PWA, VitalOS-iframe): Griff ziehen, Clip abspielen, hochgeladenes Video startet am gewählten Anfang. Der Schnitt ist hier nur mit einem synthetischen MP4 geprüft.
- [x] 2026-11-20: Eigene Übungsvideos (ELD-35, Freeze-Ausnahme, nur der Videoteil): In der Übung Kamera (`capture=environment`) oder Galerie, Prüfung (100 MB, 60 s, optionaler Ausschnitt), resumable Upload nach Firebase Storage, Zuordnung in Firestore `exerciseVideos/{exerciseId}`. Die Übungsansicht spielt das eigene Video, sonst den bisherigen Fallback. Rules liegen im Repo (`storage.rules`, `firestore.exercise-videos.rules`) und sind nicht deployed. Der Bucket `fitness-aos.firebasestorage.app` und `fitness-aos.appspot.com` antworten mit 404; Storage ist nicht angelegt.
- [x] 2026-11-14: Abgeschlossene Runs als `HIIT ABS`-Activity mit eingeklappten Übungsdetails protokollieren; Gast-Outbox beim Login übernehmen und Konten trennen (`f491f5cb`); fehlgeschlagenes Session-Logging stoppt den Track-Fortschritt (`e6fd6cd3`). Fitness-Session-UI als Folge-Ticket in `fitness-dev/TODO.md`.

- [x] 2026-11-23: Runner in der Shell unter der Tab-Leiste (`z-index: 40`, `--sixpack-top`/`--sixpack-nav`), Issue #53.
- [x] 2026-11-12: Shell-Embed `embed.jsx` (`SixPackEmbed`) plus `push.js`. Standalone (`main.jsx`) unverändert. Runner-Overlay `z-[100]` damals nicht angefasst.
- [x] Selfies mit bestehendem Firebase-Login über Firestore geräteübergreifend synchronisieren; Offline-Queue beibehalten.

- [x] Bestehende Photo-Auth/Galerie, Fitness-API und Cloud-Sync zu einem Ablauf zusammenführen; geschützten Altbestand importieren.

- [x] AGENTS.md mit Dateizuständigkeiten, finalem Foto-Vertrag und Dev/Fitness/Release-Ablauf anlegen; alte CLAUDE-Deploy-Aussagen korrigieren.

- [x] 2026-10-17: Reales Handy → Laptop Selfie-Sync vom Nutzer bestätigt; Abnahme und verbleibende Testgrenzen dokumentieren.

- [x] 2026-10-17: Übungen vor Workout-Start öffnen: Muskelgrafik, Anleitung, Video und Rückkehr zur Liste.
- [x] 2026-10-20: Deutlichen zweistufigen Piep-Tüt-Ton am Ende jeder Runner-Übung ergänzen.
- [x] 2026-10-20: Englische Abschlussansage nach dem Workout ergänzen.
- [x] 2026-10-22: Aktuelle Runner-Übung wiederholen können und Audio-Mix vor jeder Ansage/jedem Piep erneut setzen.
- [x] 2026-11-27: Original-Woche 3 aus fünf Screenshots übernommen (Tage 15/16/18/19/20); vorläufige Progression ersetzt. Standardflow: `docs/WORKOUTS-HINZUFUEGEN.md`, Build-Validierung und Folgen-Regression.
- [ ] Woche 3: Technik/Muskelzuordnung der zehn neuen Katalogübungen prüfen; fehlende Originaldemos und Handy-Runner abnehmen.
- [x] 2026-11-11: Woche 3 vorläufig ergänzt (`catalog/6pack/week3_workouts.yml`, App-Tage 15/16/18/19/20): Progression aus Woche 2, nur Übungen mit verifizierter Demo; Regressionstest in `scripts/test-exercise-details.mjs`. Am 2026-11-27 durch Original-Screenshots ersetzt.
- [ ] Wöchentlich: eine weitere Woche des 6 Pack Promise-Programms mit verifizierten Workouts ergänzen. (Woche 2 Tag 1/2/4/5/6 erledigt 2026-10-23; Woche 3 erledigt 2026-11-11; Woche 4 offen.)
- [ ] Verlässliche öffentliche Demos für Rolling Jackknifes und die seitliche Accordian-Crunch-Variante sind noch nicht bestätigt. Ein generisches Accordion-Video ist nicht als seitliche Variante verifiziert und bleibt unverknüpft; Sprinter Tuck Planks / Canoe Crunch haben nur Näherungs-Videos.
- [ ] Offline-Video-Clips (Katalogprüfung 2026-10-29): YouTube/Vimeo-Embeds sind nicht im App-Cache speicherbar. Für Offline-Wiedergabe eigene MP4s unter `public/videos/<exercise_id>.mp4` erstellen und in den Build aufnehmen:
  - [ ] `twenty_one_crunch` — "21" Crunch
  - [ ] `v_ups` — "V" Ups
  - [ ] `ninety_ninety_crunch` — 90/90 Crunch
  - [ ] `canoe_crunch` — Canoe Crunch
  - [ ] `cross_knee_planks` — Cross Knee Planks
  - [ ] `crunch_and_twists` — Crunch and Twists
  - [ ] `drunken_mountain_climbers` — Drunken Mountain Climbers
  - [ ] `flutter_kicks` — Flutter Kicks
  - [ ] `frog_crunches` — Frog Crunches
  - [ ] `hands_back_tucks` — Hands Back Tucks
  - [ ] `heels_to_the_heavens` — Heels to the Heavens
  - [ ] `jackknifes` — Jackknifes
  - [ ] `legs_straight_windshield_wipers` — Legs Straight Windshield Wipers
  - [ ] `marching_planks` — Marching Planks
  - [ ] `mountain_climbers` — Mountain Climbers
  - [ ] `prayer_crunch` — Prayer Crunch
  - [ ] `scissors` — Scissors
  - [ ] `side_crunches` — Side Crunches
  - [ ] `side_plank_lifts` — Side Plank Lifts
  - [ ] `sprinter_tuck_planks` — Sprinter Tuck Planks
  - [ ] `standing_ab_twists` — Standing Ab Twists
  - [ ] `starfish_crunch` — Starfish Crunch
  - [ ] `tuck_planks` — Tuck Planks
  - [ ] `upper_circle_crunches` — Upper Circle Crunches
- [ ] Keine Video-URL vorhanden: `accordian_crunches` (Accordian Crunches), `bent_knee_windshield_wipers` (Bent Knee Windshield Wipers), `rolling_jackknifes` (Rolling Jackknifes), `any_ball_btb_pass` (The "Any Ball" BTB Pass). Eigene MP4s ergänzen, falls für diese Übungen Video-Abdeckung gewünscht ist.
- [ ] Cache-Prüfung: für die vier bereits vorhandenen MP4-Quellen CORS-/Cache-Antworten im Browser verifizieren; der Cloud-Checkout konnte deren Host wegen DNS-Ausfall nicht erreichen. Cache-Fehler werden derzeit still behandelt.
- [ ] Video-Cache auf echtem iPhone online vorladen, danach Flugmodus aktivieren und mehrere Workout-Wechsel abnehmen; insbesondere Cache-Einträge und Playback prüfen.
- [ ] iPhone/PWA: Das Mitteilungsfeld dimmt den sichtbaren Inhalt als iOS-Systemoberfläche; Screen Wake Lock gilt nur für sichtbare Dokumente. iOS suspendiert Web-Audio im Hintergrund. Runner setzt Audio bei Rückkehr jetzt erneut fort; auf echtem iPhone prüfen. Kontinuierliches Audio bei verdeckter/gesperrter PWA würde eine native iOS-Audio-Session mit Background-Audio-Konfiguration erfordern.
- [x] 2026-10-29: Doppelte erste Workout-Benachrichtigung verhindert: Runner-Benachrichtigungen erscheinen erst nach dem tatsächlichen Timerstart, pro Übungsschritt höchstens einmal.
- [ ] Passende öffentliche Demo für Any Ball BTB Pass ergänzen.
- [ ] Neue Übungsdetails am Handy inklusive Video-Wiedergabe abnehmen.
- [x] 2026-10-23: Drehplan für die 9 offenen bzw. unsicheren Woche-2-Videos mit Priorität, Bewegungshinweisen und Dateinamen erstellt (`docs/VIDEO-DREHPLAN-WOCHE-2.md`).
- [x] 2026-10-20: 6Pack-dev-Pilot: In-App-Changelog mit den Commits des Deploy-Pushes.
- [ ] In-App-Changelog nach erfolgreichem 6Pack-Pilot auf die weiteren Apps ausrollen.

- [x] Offline-Cache über App-Updates erhalten: gemeinsame SW-Strategie, API-Migration, vollständiges Asset-Precache und sichere Installation.

- [x] 2026-10-21: Pilot durch gemeinsamen VitalOS-Changelog ersetzen; Bestätigungsschlüssel erhalten.

- [x] 2026-10-21: Im Shell-Betrieb einen gemeinsamen VitalOS-Changelog mit App-Änderungen und zentraler Bestätigung nutzen.

- [x] 2026-10-24: Push-Registrierungsfehler sichtbar machen, bestehende Geräte erneut registrieren und verspäteten App-Start-Timer entfernen.
- [x] 2026-10-29: Runner-Intro mit Satzpause; Übungsansage in natürlichem Tempo und danach voller 5-Sekunden-Countdown; Wiederholen startet sofort weiter, manuelle Start-/Pause-Buttons entfernt.
- [x] 2026-10-29: Welcome nicht abbrechen; Equipment-Einleitung immer sprechen; danach Übungsansage + 5–1 und erst nach Timerstart den ersten Ton.
- [x] 2026-10-29: Runner-Töne nur bei Übungsstart/-ende; 30/10-Sekunden-Hinweise bleiben Sprachansagen ohne Töne.
- [x] 2026-10-29: Cloud-Dev-pnpm-Wrapper für beschreibbare XDG-Locks/-Stores ohne Laptop- oder Host-Pfad-Abhängigkeit.
- [x] 2026-10-24: Native Android-/iOS-Projekte mit lokal geplanten Workout-Remindern aus dem Track ergänzen.
- [ ] Native Builds in Android/Xcode bzw. manuellem Native-CI-Workflow ausführen; iPhone signieren und Offline-Reminder auf beiden Geräten abnehmen (siehe docs/NATIVE-REMINDERS.md).

- [x] 2026-10-24: Genau einen kommenden 6Pack-Termin im vorhandenen Google-Kalender „Fitness“ nach Programm-Abschluss serverseitig aktualisieren; keine Terminserie/kein Kalender-Spam.
- [x] 2026-10-24: Kalender-OAuth/Secret und Calendar-Functions in Production einrichten; alle vier Functions ACTIVE und Live-Auth-Sperren geprüft.
- [ ] Google Kalender in den App-Einstellungen verbinden und echten nächsten Workout-Termin/Handy-Reminder abnehmen (docs/GOOGLE-CALENDAR.md).
- [x] 2026-10-29: Workout-Benachrichtigung fokussiert das laufende App-Fenster ohne Reload; Sync-Kontoanzeige und Abmelden in den Setup-Tab verschoben.

- [ ] PR #6 (claude-Branch `claude/6pack-improvements-vzkdzu`, Tip `0f8655c1`) am 2026-11-05 als überholt geschlossen: Intro/Wechsel/Töne und Selfie-Button sind über die Commits vom 28./29.10. auf `dev` gelandet (u. a. `042d548f`), die neueren Ansagen-Vorgaben vom 01.11. widersprechen der Branch-Umsetzung („go" beim Start). Drei darin steckende Ideen fehlen auf `dev` und sind als eigenständige Aufgaben offen:
  - [ ] Musik-Modus (Sprachansagen aus, nur Piep/Tüt für Wechsel, 30 s, 10 s) als Runner-Option.
  - [ ] Sprachansagen-Schalter im Settings-Tab (Branch: „Sprachansagen standardmäßig an (auch iOS), Schalter in Settings").
  - [ ] Workout-Ende: „Selfie aufnehmen" öffnet direkt die Kamera (`<input capture>` im Tap); Foto via `initialFiles` an `SelfiesGallery` übergeben statt nur den Selfies-Screen zu öffnen.

## 2026-11-07 — Router (cli)
- [ ] 6pack: Router-Testeintrag (bitte ignorieren)

- [ ] Gemeinsame Skills-Quelle: VitalOS/Fitness-Hosts umstellen, Skills-Stufen an gemeinsamen Video-Upload anschließen, Browser/iPhone prüfen (skills/MIGRATION.md).

- [x] Video-Control auf Coach :9150/videos/ ausliefern; vorhandene Clips über Start/Ende nachbearbeiten.

## 2026-11-27 — Video-Control: Workout-One-Take und Clip-Produktion

- [ ] Ganzes Workout als langes One-Take-Quellvideo hochladen und im lokalen Coach-/Fitness-Video-Control auf :9150 verwalten. Quellvideo separat von den kurzen Übungsvideos speichern und erhalten; das bisherige 60-Sekunden-Limit gilt für Übungsclips, nicht für das Workout-Original. Größenlimits, Upload-Fortschritt und Wiederaufnahme für lange Dateien berücksichtigen.
- [ ] Aus einem Quellvideo mehrere Clips anlegen: Start/Ende auf der Timeline markieren, Vorschau abspielen, Zielübung auswählen und echte eigenständige Videodateien extrahieren. Mehrere Bereiche derselben Aufnahme unterschiedlichen Exercises zuordnen; Herkunft und Zeitbereiche erhalten, bestehende Übungsvideos nur bewusst ersetzen. Gemeinsame Upload-/Medienauflösung für Standalone und eingebettete App weiterverwenden.
- [ ] Optional KI-gestützte Clip-Vorschläge evaluieren: Übungen und Wiederholungen erkennen, brauchbare Ausschnitte mit Start/Ende und Übungszuordnung vorschlagen. Manuell prüfen/korrigieren und erst ausdrücklich als Übungsvideos übernehmen; Anbieter, Kosten und Umgang mit privaten Aufnahmen vor Umsetzung klären.
- [ ] Forschungs-/Ideenpunkt: Aus eigenen Videos Bewegungsanimationen erstellen (z. B. Pose/Skelett oder Avatar). Machbarkeit, Bewegungstreue und Aufwand prüfen; zunächst ein bewusst ausgewählter Beispielclip, kein automatisches Ersetzen der Originalvideos.
- [ ] Video-Control: Die Zielübungs-Auswahl unten zusätzlich nach Programm/Workout/Tag anbieten, nicht nur alphabetisch. Beispiel: „Day 1“ auswählen → dessen Exercises in Workout-Reihenfolge sehen und als Clip-Ziel wählen. Vorhandene Workout-/Programmdaten nutzen; alphabetische Gesamtauswahl weiter anbieten. Damit lässt sich eine komplette Workout-Aufnahme Übung für Übung zuordnen.

- [x] 2026-11-27: Equipment in Tagesübersicht, Übungslisten und Learn sichtbar; Shuffle mit gespeicherter Equipment-Auswahl (Standard ohne Geräte), passender Auswahl und Neu-mischen. Video-Miniaturen öffnen einen eigenen Dialog, hochgeladene Clips haben weiter Vorrang.
- [ ] iPhone/PWA: Equipment-Auswahl und Vorschau eines echten hochgeladenen Clips prüfen (Ausschnitt, Schließen und Rückkehr zur Liste).

- [x] 2026-11-27: Woche 4 Tage 22 (06:30) und 23 (06:00) aus überlappenden Screenshots ergänzt; Canoe Crunch an Tag 22 mit 30 s vom Owner bestätigt. Sechs Katalogeinträge mit Equipment und Reviewstatus ergänzt.
- [x] 2026-11-27: Woche 4 durch Nachlieferung vollständig; vormals offen: Tag 25 unteres Ende fehlt (30 s offen); Tag 26 und 27 fehlen. Teiltranskript: `catalog/workout-imports/week4-pending.yml`.

- [x] 2026-11-27: Scrollen am Desktop: App-Rahmen lässt vertikalen Overflow zu.
- [ ] 2026-12-11: **Baustelle Calisthenics-Skills:** `kb/calisthenics/` (14 Skills) — Muskel-Zuordnung unvollständig/unklar (nur 9 Muskel-IDs in kb/muscles definiert, davon 3 erst ergänzt), Skill-Progressionen (wann welcher Skill als nächstes) noch nicht modelliert. Siehe `kb/calisthenics/*.yml` + `build-data.mjs` (14 Skills).

- [x] 2026-12-22: Root-Backups und lokale Browser-Testartefakte verlustfrei archiviert; Browser-Artefakte ignoriert.

- [x] 2026-12-22: Runner zeigt während des 5-Sekunden-Wechsels bereits das nächste Übungsvideo mit bestehendem Cache und Clip-Loop. Exercise-Details-Tests und Standalone-Build erfolgreich; Geräteprüfung offen.

- [x] 2026-12-22: Rest startet ohne vorgeschaltete 5 Sekunden. Verspätete Sprach-Callbacks dürfen keinen anderen Wechsel zurücksetzen. Runner-Ablauftest aktualisiert; Tests und Build erfolgreich. Sprachablauf auf Gerät noch prüfen.

- [x] 2026-12-22: Runner mit Pausieren/Fortsetzen und deutscher Testansage beim manuellen Pausieren; Fortsetzen bricht die Ansage ab. Tests und Build erfolgreich; Handy-Audio ungetestet.

- [x] 2026-12-22: Runner: Endton für Übung und Rest; Rest mit 30-/10-Sekunden-Ansagen. Nächste Übung mit Dauer und begin in, Countdown im festen 5-Sekunden-Wechsel, kein Startton und kein sichtbarer Wechsel-Countdown. Tonhöhe normalisiert. Simulierter Audio-Ablauf, 13 Embed-Tests, Exercise-Details-Tests und Build erfolgreich; echte Handy-Stimme noch ungetestet.

- [x] 2026-12-22: Workout-Gesamtdauer zählt nur Übungen und reguläre Rest-Blöcke; 5-Sekunden-Wechsel entfallen auch in Favoriten, Wochenübersicht und HIIT-Dauer. Seitenwechsel sagt Change directions in vor dem Countdown. Tests und Build erfolgreich.

- [x] 2026-12-22: Setup enthält aufklappbares Mehr Apps mit Fitness, Core Skills, Fuel, Relax, Journal und Plan. Alle Ziele HTTP 200; Exercise-Details-Tests und Build erfolgreich.

- [ ] Calisthenics / Core Skills (später): Zirkel-Reihenfolge prüfen. Aktuell erst alle Sätze einer Übung statt wechselnde Übungen/Runden. Timer-Anforderungen inzwischen umgesetzt: Holds aufwärts, keine Stoppuhr bei Reps, Satzpausen abwärts und danach +Überzeit; manuelle Satzsteuerung und Ergebnis-Slider bleiben erhalten.

- [x] 2026-12-22: Mehr Apps enthält 27 Haupt-/Mini-Apps inkl. Training und Atlas, nach Themen gruppiert. Bestehende Mini-App-Ziele HTTP 200; Build und Exercise-Details-Tests erfolgreich. Fitness bleibt zusätzlich aufgeführt; Trainings-Umbau anderer Agents unverändert.

- [x] 2026-12-22: 6PP-Header wieder als Skills-Umschalter; gemeinsamer Core-Skills-Einstieg mit Rückschalter zu Core. Host-Routing ohne direkte Hash-Manipulation getestet.

- [x] 2026-12-22: Skills-Runner: Satzpausen zählen Vorgabe herunter, signalisieren einmal bei 0 und zählen danach +Überzeit, ohne automatischen Satzstart. Holds messen bis zum Tap aufwärts; Reps zeigen keine Stoppuhr. Ergebnis-Slider in Satzpause unverändert. Zeitanker über Appwechsel/Reload; nur explizite Pause hält an. Native Hintergrund-Benachrichtigung über vorhandene Bibliothek ohne automatische Berechtigungsdialoge; Browser/TWA kann Hintergrundton nicht garantieren. Skills-Testsuite, 19 Engine-/3 Signaltests, native Alarmtests und 14 Embed-Tests bestanden. Geräte-/Anruf-Test noch offen.
