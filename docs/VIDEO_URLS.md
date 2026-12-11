# Übungsdetails und Videos

Vor „Start Workout“ öffnet ein Tipp auf eine Übung deren Detailansicht. Das gilt
für Tages-Workouts, Shuffle und gespeicherte Workouts sowie die Learn-Liste.
Zurück/Escape führt zur vorherigen Liste; Shuffle wird dabei nicht neu gewürfelt.
Die Ansicht zeigt Haupt-/Nebenmuskeln, Körpergrafik, deutsche Ausführungshinweise,
häufige Fehler und einen Video-Player. Pausen bleiben einfache Listeneinträge.

## Gemeinsame Datenquelle

`kb/exercise-videos.yml` ordnet öffentliche Autor-Demos nach Übungs-ID zu.
`catalogContent.mjs` wird von beiden Generatoren verwendet; keine zweite
Video-Zuordnung in Fitness pflegen. Ein explizites `video_url` am KB-Eintrag hat
Vorrang. Stand 2026-10-17: 20 von 21 Übungen haben eine Demo. Für
`any_ball_btb_pass` fehlt eine verlässlich passende öffentliche Demo; die UI
meldet das und bietet eine Videosuche. Keine fremde Übung als Ersatz zuordnen.
Bei Iso Reverse Crunches zeigt die Demo die Grundbewegung; die Haltephase steht
in der Anleitung. Videos sind externe Einbettungen/Dateien, keine offline
mitgelieferten Clips. Verfügbarkeit und Einbettbarkeit können sich ändern.

Muskel-IDs und `viz.body_muscles` kommen aus der Fitness-KB. Standalone verwendet
die sechs benötigten Snapshots in `kb/muscles/`; Fitness liest direkt aus
`fitness/kb/kb/muscles/`. Nach KB-Änderungen Snapshots aktualisieren.
`muscleGeometry.js` enthält unveränderte Geometrie aus body-muscles 1.0.0;
Lizenz und NOTICE liegen unter `public/licenses/`. Die Farbzuordnung kommt aus
den KB-Regionen. Tief liegende Muskeln werden über ihrer Körperregion markiert.

## Eigene Videos

Im Runner unter „Video-URL für …“ eine HTTPS-Datei, YouTube- oder Vimeo-Adresse
eintragen. Diese gerätelokale Vorgabe unter `fitness-sixpack-video-urls-v1`
überschreibt auch die Vorschau. Ein leerer Eintrag blendet das Katalogvideo aus.
Dateien starten im Runner stumm in Schleife; eingebettete Videos und die
Vorschau starten per Play. Zum Zurücksetzen alle lokalen Vorgaben mit
`localStorage.removeItem('fitness-sixpack-video-urls-v1')` löschen und neu laden.

Dauerhafte Dateien können über `video_url` innerhalb des Übungseintrags
hinterlegt werden. Relative Pfade wie `./videos/jackknifes.mp4` erhalten den
Mount-Prefix. HTTPS, relative und Site-Wurzel-Pfade werden unterstützt;
`http:`, `file:`, `data:` und Protokoll-relative URLs werden abgewiesen.
Nach Datenänderungen `node build-data.mjs` und
`node scripts/test-exercise-details.mjs` ausführen; generierte JS-Dateien nicht
manuell ändern. Fitness verwendet `scripts/build-sixpack-data.mjs`.
`publish-fitness.mjs` ist kein vollständiger Integrationsweg: das direkte
6pack-Submodule aktualisieren und den Fitness-Gitlink committen.

## Hochgeladene Übungsvideos

In der Übungsansicht kann ein angemeldetes Konto der Übung ein eigenes Video
zuordnen: „Mit Kamera aufnehmen“ (`<input type="file" accept="video/*" capture="environment">`)
oder „Aus Galerie“. Die Datei muss `video/*` sein und höchstens 100 MB.
Danach öffnet ein Vollbild-Editor (Vorschau, zwei Griffe, „Clip abspielen“,
„Hochladen“, „Abbrechen“). Hochgeladen wird erst nach „Hochladen“, und nur
der gewählte Clip, höchstens 60 Sekunden.

Der Clip wird ohne Neukodierung aus den vorhandenen Paketen geschnitten
(H.264 oder HEVC, MP4 und MOV) und als MP4 hochgeladen. ffmpeg.wasm,
MediaRecorder und eine WebCodecs-Neukodierung sind auf dem iPhone in der
Shell nicht verlässlich und werden nicht benutzt. Gelingt die Paket-Kopie
nicht, speichert die Zuordnung `clipStart` und `clipEnd`, und der Player
spielt nur diesen Bereich. Dafür muss die Datei selbst höchstens 60 Sekunden
lang sein. Diese beiden Felder erlaubt `vitalos/firestore.rules` bereits.
Neue Namen wie `trimStart` wären dort nicht zulässig.

Die Datei geht per resumable Upload nach Firebase Storage
`exerciseVideos/{exerciseId}/{uid}` im Projekt `fitness-aos`
(Bucket `fitness-aos.firebasestorage.app`, Region vor dem Anlegen `europe-west3`).
Der Dateiname ist die UID des angemeldeten Kontos, deshalb liegt höchstens ein
Objekt pro Konto und Übung. `customMetadata.uploaderUid` muss dieselbe UID sein.
Ein erneuter Upload überschreibt dieses Objekt; löschen darf dasselbe Konto.
Firestore `exerciseVideos/{exerciseId}` hält nur die Zuordnung: `exerciseId`,
`storagePath`, `uploaderUid`, `createdAt`, `duration`, `status` (`pending` oder
`approved`), `contentType`, `sizeBytes`, optional `clipStart` und `clipEnd`
(nur wenn der Ausschnitt nicht als eigene Datei geschnitten werden konnte).
Anlegen nur, solange noch kein Dokument existiert und `uploaderUid` das eigene
Konto ist. Ändern und Löschen nur durch diesen Uploader oder die vorhandene
`isCoach()`-Prüfung im VitalOS-Ruleset. `uploaderUid` bleibt beim Ändern gleich,
`storagePath` ist `exerciseVideos/{exerciseId}/{uploaderUid}`.
Keine Videodatei liegt im Git. Die Fragmente `storage.exercise-videos.rules`
und `firestore.exercise-videos.rules` werden 1:1 in `vitalos/storage.rules`
bzw. `vitalos/firestore.rules` übernommen; nur vitalos deployt sie
(automatisch nach grünem Product-Check auf master). `node scripts/test-exercise-video-rules.mjs`
prüft am lokalen Emulator (Projekt `demo-sixpack`), dass ein fremdes Konto
nicht überschreibt oder löscht, der Uploader das darf, und ohne Anmeldung
nichts geht.

Sobald so eine Zuordnung lesbar ist, spielen Detailansicht und Runner sie statt
Katalog, localStorage-Override und Bundle-Clip. Ohne Anmeldung oder ohne
Zuordnung bleibt der bisherige Fallback. Storage- und Firestore-Rules sind
seit 2026-11-21 live. Der Bucket
`fitness-aos.firebasestorage.app` existiert (Stand 2026-11-21).

### Ersetzen, Entfernen, Besitz (2026-11-26)

- Jede Datei wird vor dem Upload mit mediabunny neu verpackt (MP4, Index vorn,
  **ohne Tonspur**), auch wenn das ganze Video gewählt ist. Gelingt das nicht,
  geht beim ganzen Video die Originaldatei hoch, beim Ausschnitt
  `clipStart`/`clipEnd`.
- Vor dem Upload liest der Client `exerciseVideos/{exerciseId}`. Gehört die
  Zuordnung einem anderen Konto, bricht er ab (`exercise-video/taken`), statt
  eine Datei hochzuladen, die die Rules danach ablehnen. Die Übungsansicht
  blendet den Upload dann aus und nennt das andere Konto als Quelle.
- Lehnen die Rules das neue Dokument trotzdem ab, löscht der Client die eben
  hochgeladene Datei wieder (nur bei Erstanlage).
- Das eigene Video zeigt „Neu aufnehmen“ / „Andere Datei“ (ersetzt es) und
  „Mein Video entfernen“ mit Bestätigung: erst das Dokument, dann die Datei.
- Während Schnitt, Upload und Entfernen hält ein Screen Wake Lock den
  Bildschirm an.
- Die Lernliste markiert Übungen mit eigenem Video und zählt sie.
- Rules unverändert; Freigabe (`approved`) durch den Coach hat noch keine UI.

## Prüfung

Regressionstests prüfen Listen-Navigation, Rückkehr, unveränderten Shuffle,
expliziten Workout-Start, KB-Muskelregionen, Anleitungen, Medienarten und
fehlende/fehlerhafte Medien. Ein Build beweist keine Wiedergabe auf dem Handy;
ein realer Gerätecheck der neuen Detailansicht steht noch aus.

## Eigene Clips (ab 2026-10-24, Start mit Tag 1)

Eigene Aufnahmen ersetzen die fremde Demo pro Übung, ohne Katalog- oder Code-Änderung:
Datei als `public/videos/<exercise_id>.mp4` (alternativ `.webm`) ablegen, `node build-data.mjs`
bzw. ein normaler Build (`predev`/`prebuild`) erledigt den Rest. Vorrang: explizites `video_url`
am Übungseintrag > eigener Clip > `kb/exercise-videos.yml`. Fehlt ein Clip, bleibt die
bisherige Demo. Die URL bekommt einen Inhalts-Hash (`./videos/<id>.mp4?v=<hash>`): ein
ersetzter Clip gilt damit als neue Datei und wird nicht aus dem Video-Cache (`sixpack-videos-v1`,
Schlüssel = URL) oder dem Browser-Cache veraltet abgespielt. Eigene Clips sind same-origin und
werden vom Runner wie https-Videos offline gecacht (`videoCache.js`). Hosting: `/videos/**` mit
`Cache-Control: public, max-age=3600` (`firebase.json`).

**Tag 1 braucht 6 Clips** (Übungen, die zweimal vorkommen, brauchen nur einen):
`hands_back_tucks`, `marching_planks`, `side_plank_lifts`, `seated_ab_circles`,
`ninety_ninety_crunch`, `russian_v_tuck_twists`. Für andere Tage:
`node scripts/own-clips.mjs status --day N`.

**Aufnahme-Tipps (für den Runner):** Hochformat, Kamera fix, ganzer Körper im Bild, eine saubere
Wiederholung als nahtlose Schleife (Anfang = Ende), 5–10 s. Ton ist egal, der Runner spielt stumm.

**Import vom Handy:**
```
node scripts/own-clips.mjs import hands_back_tucks ~/Downloads/IMG_1234.MOV
node scripts/own-clips.mjs status          # Stand Tag 1, mit Warnungen (Codec, Größe, Ton)
```
`import` wandelt in H.264/yuv420p, max. 720 px breit, ohne Ton, mit `faststart` um (iPhone-HEVC
würde auf Android/älteren Geräten nicht spielen). Ein vorhandener Clip gleichen Namens wird nicht
überschrieben, sondern nach `video-downloads/` (gitignoriert) archiviert. Richtwert: unter 4 MB je Clip.

**Veröffentlichen:** Clips mit committen (`public/videos/*.mp4`), `pnpm run build`, danach der
übliche Release-Weg. Ein Build beweist keine Wiedergabe auf dem Handy: einmal auf dem Gerät prüfen
(Loop läuft, Wechsel zur nächsten Übung, Offline-Start nach einem Durchlauf).

**Fitness-Tab:** `src/views/SixPack/` in fitness-dev hat eine eigene Kopie von `catalogContent.mjs`/
`videoCache.js`. Eigene Clips dort erst nach Übernahme dieser Änderung (und eigenem `public/videos/`
samt Hosting-Header) sichtbar. Noch nicht umgesetzt.

**Update (Fitness-Tab übernommen):** `fitness-dev` liest eigene Clips jetzt ebenfalls aus seinem
`public/videos/` (`scripts/build-sixpack-data.mjs`, Hosting-Header `/videos/**` im Target `client`).
Clips nach dem Import spiegeln: `node scripts/own-clips.mjs sync ~/fitness-dev`, dort Build und Commit.
Der Fitness-Runner (`src/views/SixPack/SixPackApp.jsx`) ist ein älterer Stand ohne `videoCache.js`:
eigene Clips spielen dort als Autoplay-Loop, aber ohne Offline-Cache. Den Runner nachzuziehen
(Cache, Autostart, Gym-Timer-Töne) ist ein eigener, größerer Schritt und noch nicht gemacht.
