# Skills-Übungsvideos

Stand: 2026-10-17. Alle 14 Skills und sämtliche 65 unterschiedlichen Namen aus den Progressionen und Conditioning-Blöcken sind abgedeckt.

50 native Demo-Loops stammen aus den explizit zugeordneten öffentlichen Caliverse-Übungsseiten. 15 Übungen verwenden passende öffentliche YouTube-Tutorials. Ein Tutorial kann mehrere Progressionen erklären und ist entsprechend gekennzeichnet; es wird nicht als kurzer, zugeschnittener Demo-Loop ausgegeben.

Der Katalog speichert die exakte Zuordnung nach dem bestehenden Übungsnamen. Neue/umbenannte Progressionen müssen einen Eintrag bekommen. Der Regressionstest liest die echten App-Daten und erkennt Lücken. Keine Fuzzy-Namenssuche oder stilles Ersetzen durch ähnliche Übungen.

## Wiedergabe

- Vorschau: Video erst auf Wunsch laden; sämtliche Stufen in der Kette sind ansehbar, ohne Freischaltung oder Fortschrittsänderung.
- Runner: native Demos starten automatisch, stumm, inline und in Schleife. Tutorials benötigen einen ausdrücklichen Klick.
- In der Pause gibt es keinen aktiven Player. Blockwechsel/Verlassen entfernt den alten Player. Medien steuern weder Satz-/Pausen-Timer noch Logging oder Auto-Unlock.
- Fehler zeigt einen Hinweis mit Originalquelle; ein vorhandenes ergänzendes Skill-Tutorial bleibt verlinkt.
- Demo-Dateien werden nach dem Öffnen vollständig im gemeinsamen Gerätespeicher (`sixpack-videos-v1`, Cache Storage) gespeichert und anschließend offline als Blob abgespielt. Beim Runner-Start werden die Demos aller Trainingsblöcke nacheinander vorgeladen. Vorschauen bleiben bis zum Klick ohne Medienabruf.
- „Offline verfügbar“ erscheint erst nach erfolgreicher Speicherung. YouTube-Tutorials bleiben online; ein Embed ist keine lokal gespeicherte Videodatei.
- Skills hat weiterhin keinen eigenen Clip-Upload oder Schnitt und keine automatische Zuordnung eigener 6Pack-Clips zu Skills-Stufen.

## Prüfung

Alle 50 Demo-URLs waren per HTTP erreichbar und ließen sich mit ffprobe als H.264-Video mit ca. 3–36 Sekunden Dauer lesen. Viele Originalserver senden application/octet-stream; deshalb wurde nicht allein auf den Content-Type vertraut. Alle 15 Tutorial-Zuordnungen (11 eindeutige Videos) wurden über YouTube-oEmbed einschließlich Originaltitel/Autor aufgelöst. Das beweist keine Wiedergabe auf jedem Mobilgerät.

Regressionen: vollständiger Katalog, wirkliche Player-Komponente (Loop/Mute/Inline/Opt-in/Fehler), wirklicher Runner ohne Medien in der Pause, Vorschau einer gesperrten Stufe ohne Unlock. Standalone-Produktionsbuild erfolgreich. Handy-/Autoplay-Abnahme noch offen.

## Zuordnung

| Übung | Art | Originalquelle |
| --- | --- | --- |
| Klimmzüge | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/pull-up-73) |
| Explosive Klimmzüge | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/explosive-pull-ups-1418) |
| Chest-to-Bar Pull-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/chest-to-bar-pull-ups-1422) |
| Bar Dips | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/straight-bar-dips-96) |
| Muscle-Up Negative | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/bar-muscle-up-negative-485) |
| Muscle-Up | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/muscle-up-61) |
| Plank | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/plank-69) |
| Planche Lean | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/planche-lean-538) |
| Frog Stand | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/frog-stand-65) |
| Tuck Planche | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/planche-tuck-on-the-floor-535) |
| Advanced Tuck Planche | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/planche-tuck-advanced-1282) |
| Straddle Planche | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/planche-straddle-147) |
| Full Planche | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/planche-100) |
| Scapula Pulls | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/scapula-pull-up-52) |
| Tuck Front Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/front-lever-tuck-hold-on-bar-1271) |
| Advanced Tuck Front Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/front-lever-advanced-tuck-hold-1275) |
| One Leg Front Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/front-lever-one-leg-hold-1277) |
| Straddle Front Lever | Tutorial | [FitnessFAQs](https://www.youtube.com/watch?v=AGhb8V8M758) |
| Full Front Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/front-lever-46) |
| Skin the Cat | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/skin-the-cat-150) |
| Tuck Back Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/back-lever-tuck-779) |
| Advanced Tuck Back Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/back-lever-tuck-advanced-710) |
| Straddle Back Lever | Tutorial | [Jacked Gymnastics](https://www.youtube.com/watch?v=-H0jvoX9D4U) |
| Full Back Lever | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/back-lever-127) |
| Pike Push-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/pike-push-up-17) |
| Elevated Pike Push-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/pike-push-up-feet-elevated-519) |
| Wall Handstand Push-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/wall-handstand-push-up-1619) |
| Freestanding Handstand Push-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/handstand-push-up-1395) |
| Tuck L-Sit | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/l-sit-tuck-500) |
| L-Sit | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/l-sit-26) |
| Straddle L-Sit | Tutorial | [PowerMonkeyFitness](https://www.youtube.com/watch?v=F6o417SxU1g) |
| V-Sit | Tutorial | [SaturnoMovement](https://www.youtube.com/watch?v=XblDyJlfe3k) |
| Assisted Squats | Tutorial | [VIVOBAREFOOT](https://www.youtube.com/watch?v=p83ngGsZhp4) |
| Deep Squats | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/squat-104) |
| Step-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/step-up-1053) |
| Negative Pistol Squats | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/pistol-squat-negative-246) |
| Full Pistol Squat | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/pistol-squats-58) |
| Support Holds | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/parallel-bar-support-hold-128) |
| Vertical Flag | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/vertical-flag-hold-1451) |
| Tuck Human Flag | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/tucked-human-flag-hold-1512) |
| Straddle Human Flag | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/straddle-human-flag-hold-1514) |
| Full Human Flag | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/human-flag-hold-124) |
| Archer Pull-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/archer-pull-up-47) |
| Weighted Pull-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/weighted-pull-ups-1429) |
| One Arm Negative Pull-Ups | Tutorial | [Арсений Ким](https://www.youtube.com/watch?v=ps9YtCe6Gn0) |
| Assisted One Arm Pull-Up | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/one-arm-pull-up-band-assisted-591) |
| Candlestick | Tutorial | [Kapoor D](https://www.youtube.com/watch?v=kW_gkNKe1ls) |
| Dragon Flag Negatives | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/dragon-flag-negatives-1504) |
| Tuck Dragon Flag | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/tucked-dragon-flag-raises-1564) |
| Full Dragon Flag | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/dragon-flags-22) |
| Korean Dips | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/korean-dips-97) |
| Back Lever Pull-Ups | Tutorial | [THENX](https://www.youtube.com/watch?v=eENtk8YZBLE) |
| Hefesto Negatives | Tutorial | [THENX](https://www.youtube.com/watch?v=eENtk8YZBLE) |
| Full Hefesto | Tutorial | [THENX](https://www.youtube.com/watch?v=eENtk8YZBLE) |
| Handstand Balance | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/handstand-67) |
| Handstand Shifting | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/straddle-handstand-side-leans-1393) |
| Finger Support Handstand | Tutorial | [Anton](https://www.youtube.com/watch?v=QKRG9g_Yo5g) |
| One Arm Handstand | Tutorial | [Anton](https://www.youtube.com/watch?v=QKRG9g_Yo5g) |
| Incline One Arm Push-Up | Tutorial | [Miguel Aragoncillo](https://www.youtube.com/watch?v=efchxULAT6M) |
| Archer Push-Ups | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/archer-push-up-13) |
| One Arm Push-Up | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/one-arm-push-up-94) |
| Airborne Squat | Tutorial | [Flow Motion Fitness](https://www.youtube.com/watch?v=xfl7SDj0Gzs) |
| Shrimp Squat (einarmig halten) | Tutorial | [Flow Motion Fitness](https://www.youtube.com/watch?v=xfl7SDj0Gzs) |
| Full Shrimp Squat | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/shrimp-squat-1118) |
| Hollow Body Hold | Demo-Loop | [Caliverse](https://www.caliverse.app/exercises/hollow-body-hold-32) |


## Ergänzung 2026-10-23

Der eigenständige Katalog enthält jetzt die fehlende Zielstufe „One Arm Pull-Up“
(ohne Unterstützung). Dafür wird das bereits zugeordnete FitnessFAQs-Skill-Tutorial
verwendet, ausdrücklich als Tutorial und nicht als Demo. Damit sind 66
unterschiedliche Übungsnamen abgedeckt (50 Demos, 16 Tutorial-Zuordnungen).

## Offline-Vertrag (2026-12-01)

React-Player, Design-Varianten und Runner verwenden denselben Player/Cache.
Der App-Worker importiert `video-offline-sw.js` aus der gemeinsamen 6Pack-Quelle.
Caliverse/ATHLEAN-X erlauben teilweise keinen CORS-Abruf. Solche öffentlichen
Dateien landen als vollständige opaque Response im Cache und werden vom Worker
an native Videoanfragen geliefert; sie werden nicht als leere Blobs ausgegeben.
Vor einer Erfolgsmeldung wird ihre Decodierbarkeit im nativen Player geprüft.
Ein Host ohne diesen Worker kann diese Quellen online abspielen, meldet sie
aber nicht als offline verfügbar. YouTube-Tutorials bleiben online erforderlich.
Die getrennten Hosting-Origins haben jeweils ihren eigenen Gerätespeicher.
