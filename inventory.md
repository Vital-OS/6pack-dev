## App und Einstieg

**6Pack** (`repo/package.json`, Version 0.1.0) – 6-Pack-Programm mit Workout-Runner, Learn, Shuffle, Favoriten, Selfies, Eat und eingebetteten Core Skills. Pfade unten gelten relativ zu `repo/`.

**Lücken in der Vorlage:** `.dashboard/inventory.yml`, `PRODUCT.md`, `apps/*/PRODUCT.md` und `src/views/**/AUDIT.md` fehlen. Es gibt keinen `src/`-Ordner (`AGENTS.md:4`). Eine Abstimmung mit einer Owner-Produktwahrheit war daher nicht möglich. Die Einstiege habe ich aus dem Code ermittelt. `state/inventory.md` fehlt; der letzte Lauf ist laut `state/inventory.meta.json` am 2026-12-21 fehlgeschlagen.

**Einstiege:**
- Standalone: `main.jsx:62-87`. `Root` liest den Hash als Route (`main.jsx:63`) und rendert `SixPackEmbed` oder bei `skills`/`skills/…` `SkillsEmbed` (`main.jsx:76-81`).
- VitalOS-Shell/Fitness: `embed.jsx:8-55` (`SixPackEmbed`, Route und `onNavigate`). `SixPackPromiseCard.jsx` ist nur ein Re-Export.
- Router: `screenFromRoute` und `routeFromState` (`SixPackApp.jsx:136-192`); veröffentlichte Screens in `PUBLISHED_SCREENS` (`SixPackApp.jsx:117-123`). Der Runner hat bewusst keine Route.
- Screen-Switch: `SixPackApp.jsx:2458-2504`. Home-Menü: `SixPackApp.jsx:308-317`.
- Store-Build (`storeBuild.js:3`) blendet Eat und Selfies aus (`SixPackApp.jsx:316`).
- Separater Build `--mode skills` für Core Skills (`vite.config.js:57`, `package.json:26-27`).

## Funktionen nach View

| Bereich | Einstieg / Nutzeraufgabe | Stand | Was fehlt | Beleg |
|---|---|---|---|---|
| Home | Startscreen: heutiges Workout oder Ruhetag, Menü, Wechsel zu Skills, Einstellungen | benutzbar | Layout am Handy laut NEXT.md nicht visuell abgenommen | `SixPackApp.jsx:301-382`, `SixPackApp.jsx:2458`, `NEXT.md` |
| Track (Verlauf) | `#track[/<woche>]`, 8 Wochen, Tag öffnen | benutzbar | `completedDays` wird im UI nicht mehr angezeigt, Nutzen offen (NEXT.md); Woche 4 fehlt laut TODO.md | `SixPackApp.jsx:83`, `SixPackApp.jsx:963-1076`, `SixPackApp.jsx:2461`, `TODO.md` |
| Day (Tagesansicht) | `#day/<n>`: Übungen ansehen, Workout starten, Favorit setzen | benutzbar | Ruhetage zeigen nur einen Hinweistext | `SixPackApp.jsx:1078-1114`, `SixPackApp.jsx:2489-2501` |
| Runner | Workout mit Timer, Sprachansage, Pieptönen, Wiederholen; Abschluss wird protokolliert (HIIT-ABS-Activity) | benutzbar | Sprachansagen und Gym-Timer-Töne am Handy ungeprüft (NEXT.md); Stimme ELD-35 nicht beauftragt (TODO.md); keine Route (Absicht) | `SixPackApp.jsx:1235`, `SixPackApp.jsx:2356-2380`, `SixPackApp.jsx:2502-2504`, `workoutDoc.js` |
| Learn | `#learn`: Übungskatalog mit Suche, Coaching-Notizen, Calisthenics-Skills | benutzbar | Skills-Link nur mit Host (`onOpenSkill`); Notizen kommen vom Host | `SixPackApp.jsx:406-524`, `SixPackApp.jsx:526-560`, `SixPackApp.jsx:2462`, `SixPackApp.jsx:2479-2483` |
| Übungsdetail | `#learn/exercise/<id>` u. a.: Muskelgrafik, Anleitung, Video | benutzbar | Demos für Rolling Jackknifes und Accordion-Crunch nicht bestätigt (TODO.md) | `ExerciseDetailScreen.jsx`, `ExerciseMuscles.jsx`, `SixPackApp.jsx:2463-2478`, `TODO.md` |
| Eigene Übungsvideos | In der Übung Kamera/Galerie, Clip-Schnitt, Upload nach Firebase Storage | halb fertig | Storage-Bucket laut TODO.md (2026-11-20) nicht angelegt, Rules nicht deployed; Coach-Freigabe ohne UI; iPhone-Prüfung offen; nicht erneut geprüft | `ExerciseDetailScreen.jsx:6`, `ExerciseDetailScreen.jsx:42`, `ExerciseVideoUpload.jsx`, `ExerciseClipEditor.jsx`, `exerciseVideoCloud.js`, `SixPackApp.jsx:10`, `TODO.md` |
| Shuffle | `#shuffle`: Zufallsworkout nach Ausrüstung, starten, Favorit | benutzbar | – | `SixPackApp.jsx:648`, `SixPackApp.jsx:2488`, `workoutEquipment.js` |
| Favoriten | `#favorites`: gemerkte Workouts starten oder entfernen | benutzbar | – | `SixPackApp.jsx:562-646`, `SixPackApp.jsx:2485` |
| Einstellungen | `#settings` (`#setup` wird umgeleitet): Tageserinnerung (Push/lokal), Offline-Videos, Sync-Anmeldung | benutzbar | Push braucht Konto und Firebase; nur sichtbar mit `hasSettings` | `SixPackApp.jsx:850-961`, `SixPackApp.jsx:2100-2101`, `SixPackApp.jsx:2459`, `main.jsx:36-61`, `push.js`, `reminder.js`, `nativeReminders.js` |
| Kalender-Erinnerung | Google-Kalender verbinden/trennen (in Einstellungen) | halb fertig | Nur mit Anmeldung; Cloud Functions vorhanden, Live-Betrieb im Repo nicht belegt | `SixPackApp.jsx:958`, `CalendarReminderSettings.jsx`, `googleCalendarClient.js:11-27`, `functions/index.js:92-170` |
| Selfies | `#selfies`: Fortschrittsfotos, Login, Cloud-Sync | benutzbar | Im Store-Build ausgeblendet; Handy→Laptop-Sync laut TODO.md bestätigt | `SixPackApp.jsx:2487`, `SelfiesScreen.jsx:7-52`, `SelfiesGallery.jsx`, `selfieCloud.js`, `photoClient.mjs` |
| Eat | `#eat`: iframe auf Fuel-Schnelleinstieg; im Shell-Betrieb Wechsel zu `fuel` | benutzbar (Einbettung) | Inhalt liegt in `public/eat/` bzw. extern, nicht in diesem Repo | `SixPackApp.jsx:384-404`, `SixPackApp.jsx:2486`, `SixPackApp.jsx:2194-2197`, `public/eat/index.html` |
| Core Skills | `#skills[/<id>]`: Calisthenics-Skills, Fortschritt, eigener Runner, 3 Design-Varianten | benutzbar | Eigener Build/Deploy (`deploy-skills.yml`); Design-Wahl nur im Skills-Setup | `main.jsx:76-81`, `skills/embed.jsx:11`, `skills/CoreSkills.jsx:56`, `skills/designs/index.js:7`, `skills/data/catalog.js` |
| Cloud-Sync Workouts/Programm | Login (Google; in nativer App E-Mail), Workout-Abgabe, Programm laden/speichern | benutzbar | Ohne Login bleibt alles lokal (`main.jsx:52`) | `main.jsx:84`, `sixpackCloud.js:115-155`, `programSync.js`, `SixPackApp.jsx:2356-2362` |
| Native/Android | Capacitor-App „Six Pack“, APK-Banner im Android-Browser | benutzbar | iOS-Projekt vorhanden, Release-Pfad im Repo nicht belegt | `main.jsx:12-33`, `capacitor.config.json`, `android/`, `.github/workflows/native-build.yml` |
| Analytics | Anonymer PostHog-Start nur im Standalone-Landing | Gerüst (nur Messung) | Keine Nutzerfunktion | `main.jsx:11-15`, `analytics/posthog.js` |

## Nicht erreichbare oder unklare Views

| Bereich | Befund | Beleg |
|---|---|---|
| Video-Control-Panel / PWA „6Pack Videos“ | TODO.md meldet das Panel als erledigt, aber `video-control/` ist leer; `vite.config.js` und `package.json` enthalten keinen Eintrag oder Script dazu. Im Repo nur ein Redirect `/videos` → `https://vos-video-control.web.app`. Im Repo nicht nachweisbar. | `video-control/` (leer), `firebase.json:16-19`, `TODO.md` |
| `#exercise/<id>`, `#note/<id>` | Alias-Routen werden geparst, `routeFromState` erzeugt `exercise/<id>` nur als Fallback; keine eigene UI. | `SixPackApp.jsx:166-171`, `SixPackApp.jsx:185-188` |
| Screen `runner` per Route | Absichtlich nicht per Hash erreichbar. | `SixPackApp.jsx:112`, `SixPackApp.jsx:180` |
| Home-Eintrag „Eat“ bei Host mit `onSubNav` ohne Shell | Öffnet externe Fuel-Seite statt In-App-Screen. | `SixPackApp.jsx:308-310`, `SixPackApp.jsx:25` |
| `completedDays` | Wird im UI nicht mehr angezeigt; Zweck in Sync offen. | `NEXT.md` |
| `skills/main.jsx`, `skills/index.html` | Eigener Standalone-Build für Core Skills, nicht Teil des 6Pack-Bundles. | `vite.config.js:57`, `skills/main.jsx` |

Hinweis: „Stand“ beruht auf Code- und Verdrahtungsprüfung. Geräte- und Live-Abnahmen aus `TODO.md`/`NEXT.md` sind datierte Behauptungen und nicht erneut belegt. Die Zeilenangaben stammen aus dem gelesenen Stand; einzelne Dateien ohne Zeile habe ich als Ganzes geprüft.

## Änderungen seit letzter Inventur

Entfällt: `state/inventory.md` existiert nicht (letzter Lauf laut `state/inventory.meta.json` fehlgeschlagen, 2026-12-21, Quelle 84367e0). Dies ist die erste belegbare Inventur. Neuester Commit laut `work/evidence.json`: f6f3294 (anonymer PostHog-Pilot, 2026-12-27).
