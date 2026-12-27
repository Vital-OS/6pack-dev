# Android-App „Six Pack“ (Capacitor)

Stand 2026-12-27. Aus dem Code geprüft, nicht TWA.

## Was es ist
- **Capacitor 8** mit eingebetteter Web-App (`capacitor.config.json`: `webDir: dist`, kein `server.url`).
  Native Plugins: `@capacitor/local-notifications` (Reminder, siehe `docs/NATIVE-REMINDERS.md`) und `@capacitor/app`.
- `applicationId` / Namespace: `at.vitalos.sixpack` — **nicht ändern**, sonst brechen Updates.
- Launcher-Name: **Six Pack** (`android/app/src/main/res/values/strings.xml`).
  Debug-Builds heißen **Six Pack (Debug)** (`android/app/src/debug/res/values/strings.xml`).
  Die PWA heißt weiter „6Pack“ (`public/manifest.webmanifest`).
- Icon: das 6-Kacheln-Logo der PWA (vorher Capacitor-Platzhalter), adaptives Icon auf dunklem Grund.

## Build und Veröffentlichung
Workflow `.github/workflows/native-build.yml` (Start manuell: Actions → „Native 6Pack builds“ → Run, Plattform `android` oder `both`).
- Mit Secrets: `assembleRelease` + `bundleRelease`, Signatur wird mit `apksigner verify` geprüft.
- Ohne Secrets: Fallback auf Debug-APK mit Warnung im Log.
- Release `android-latest` (fester Link) enthält `six-pack.apk` (+ `six-pack.aab` nur bei Signierung)
  und als Alias `6pack-app-debug.apk` (gleicher Inhalt, alter Link bleibt gültig).
  - https://github.com/Vital-OS/6pack-dev/releases/download/android-latest/six-pack.apk
- `versionCode` = GitHub-Run-Nummer (steigt automatisch), `versionName` = `1.0.<Run>`.

## Einmalig: Keystore erzeugen und Secrets setzen
```sh
keytool -genkeypair -v -keystore sixpack-release.jks -alias sixpack -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 sixpack-release.jks > sixpack-release.jks.b64
gh secret set ANDROID_KEYSTORE_BASE64 -R Vital-OS/6pack-dev < sixpack-release.jks.b64
gh secret set ANDROID_KEYSTORE_PASSWORD -R Vital-OS/6pack-dev
gh secret set ANDROID_KEY_ALIAS -R Vital-OS/6pack-dev          # z. B. sixpack
gh secret set ANDROID_KEY_PASSWORD -R Vital-OS/6pack-dev
```
Die `.jks`-Datei und die Passwörter sicher sichern (Passwortmanager). Geht der Keystore verloren,
können installierte Apps nicht mehr aktualisiert werden. Nie ins Repo einchecken.

Hinweis: Debug- und Release-signierte APKs mit gleicher `applicationId` lassen sich nicht überinstallieren;
die alte Debug-App einmalig deinstallieren (Reminder-Einstellungen gehen verloren).
