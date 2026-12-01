# Videos auf dem Gerät

Stand 2026-12-01. Gemeinsame Quelle: 6pack-dev, auch für Core Skills/Fitness.

- Vollständige Videodateien liegen in Cache Storage `sixpack-videos-v1`.
  localStorage enthält keine Videobytes. Der Cache bleibt bei App-Updates erhalten.
- 6Pack lädt den aktuellen und geöffnete Trainingspläne vor. Details und
  Vorschauen lesen zuerst den Cache und laden fehlende Dateien vollständig nach.
- Skills lädt Demos nach dem ausdrücklichen Öffnen bzw. beim Runner-Start;
  dessen weitere Trainingsblöcke werden nacheinander vorgeladen.
  Alle Skills-Designs verwenden denselben Player.
- CORS-fähige Dateien spielen als lokale Blob-URLs. Firebase-Datei-Zuordnungen
  bleiben zusätzlich lokal erhalten, damit ein Offline-Neustart nicht erst auf
  `getDownloadURL` warten muss. Ersetzte Dateien erhalten einen Versionsparameter.
- Caliverse/ATHLEAN-X ohne CORS: vollständige opaque Response, native
  Decodierprüfung vor Erfolgsmeldung, Wiedergabe durch `videoOfflineSW.js`.
  Der Host muss diesen gemeinsamen Worker mit ausliefern und importieren.
- „Offline verfügbar“ bedeutet: Cache-Schreibvorgang abgeschlossen. Quota-,
  Netz-, Codec- und Schnittfehler werden nicht als Speichererfolg ausgegeben.
- YouTube/Vimeo sind Online-Embeds. Cache gilt pro Origin und Browserprofil;
  6Pack, Skills und Fitness benötigen auf ihren Domains jeweils einen Download.
  Löschen von Website-Daten/Browser-Eviction entfernt auch die Videos.

## Schnitt in Video-Control

Neue Uploads in Video-Control verwenden denselben exakten Schnitt.
„Ausschnitt speichern“ lädt die bestehende Datei und erzeugt im Worker eine
neue stumme H.264-MP4 mit WebCodecs. Es wird nur diese gekürzte Datei als Ersatz
hochgeladen. Dauer/Größe werden aktualisiert, alte Abspielgrenzen entfallen,
Status wird `pending`, ursprüngliches Erstelldatum bleibt erhalten.
Unterstützt das Gerät die Neukodierung nicht oder schlägt der Schnitt fehl,
beginnt kein Upload. Mobile Erst-Uploads behalten ihren bestehenden Paketkopie-
Weg; er darf an Schlüsselbildgrenzen abweichen und ist kein exakter Nachschnitt.

## Prüfung

- `node scripts/test-video-cache.mjs`
- `node scripts/test-exercise-video-preview.mjs`
- `node scripts/test-video-control.mjs`
- `pnpm run test:skills`
- `node scripts/test-video-browser.mjs` (lokal Chromium + ffmpeg erforderlich)

Der Browsertest prüft echtes Offline-Playback nach Reload, eine Quelle ohne
CORS über den Worker und einen echten Schnitt: 3 Sekunden Rot/Grün/Blau werden
zu 0,8 Sekunden Grün, ohne entfernte rote/blaue Frames in der Ausgabedatei.
Angemeldeter Firebase-Ersatz und iPhone-Abnahme bleiben separat erforderlich.
