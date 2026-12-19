# Android release (owner's laptop)

Release signing and Play uploads happen on the owner's laptop only. Nothing in this
repo or in CI holds the keystore. Current version: versionCode 13, versionName 1.0.12,
applicationId `com.wellmindly.app`.

## Needs
- Node 22, JDK 21, Android SDK (Android Studio installs both SDK and a JDK).
- The upload keystore (`.jks`) and its passwords.
- Build variables in a local `.env.production.local` (git-ignored, never commit):
  `VITE_API_URL`, and optionally `VITE_GOOGLE_CLIENT_ID`.
  - `VITE_GOOGLE_CLIENT_ID` may be left unset or set to the same ID that
    `src/config.ts` bundles (`942167444638-jcpv….apps.googleusercontent.com`): that is
    the production web OAuth client, and its Google Cloud project holds the Android
    OAuth clients registered for the Play signing SHA-1. Any other ID breaks native
    Google sign-in in the store build.
  - `VITE_GA_MEASUREMENT_ID` must **not** be set. The Android build ships without
    Google Analytics, as the Play Data safety form says
    (`docs/legal/play-data-safety.md`). The release build enforces this
    (`android/app/release-bundle-check.gradle`; debug builds are not checked): a
    release with a GA ID baked in stops with "has a Google Analytics measurement ID".
  After changing a variable, run `npm run build` and `npx cap sync android` again:
  the check reads the web app copied into `android/app/src/main/assets/public`.
- A device or emulator with USB debugging, and `adb` on the PATH.

## 1. Signing config (once)
Create `android/keystore.properties` (git-ignored):

    storeFile=/absolute/path/to/wellmindly-upload.jks
    storePassword=...
    keyAlias=...
    keyPassword=...

A relative `storeFile` is resolved from `android/app`. A release build now **fails
with a clear message** if this file is missing or incomplete; it never falls back to
the debug key. Debug builds do not need it.

No keystore yet: `keytool -genkeypair -v -keystore wellmindly-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`.
Back it up somewhere safe (password manager plus an offline copy). Play App Signing
keeps the real app-signing key, so a lost upload key can be reset through Play support.

## 2. Build
From the repo root:

    git checkout main && git pull
    npm ci --legacy-peer-deps
    npm run verify
    npm run build
    npx cap sync android
    cd android
    ./gradlew clean bundleRelease assembleRelease

Outputs:
- Play upload: `android/app/build/outputs/bundle/release/app-release.aab`
- Device test APK: `android/app/build/outputs/apk/release/app-release.apk`
- R8 mapping (keep it for crash reports): `android/app/build/outputs/mapping/release/mapping.txt`

## 3. Check the signature
    $ANDROID_HOME/build-tools/<version>/apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk

The certificate must be your upload key, not "Android Debug".

## 4. Test the release build on a device
R8 is on, so test the release build, not just debug.

    adb install -r android/app/build/outputs/apk/release/app-release.apk

Check: app opens past the splash; email sign-in; Google sign-in; a check-in saves and
appears in results; a quiz runs to its result; booking screens load; share and PDF
download work; the keyboard does not cover inputs; back button behaves; offline shows
an error state, not a blank screen. If something works in debug but not here, it is
usually a missing keep rule in `android/app/proguard-rules.pro`.

## 5. Upload to Play internal testing
1. Bump `versionCode` (and `versionName` if the version changes) in `android/app/build.gradle`. Each upload needs a higher versionCode than any before it.
2. Play Console > the app > Testing > Internal testing > Create new release.
3. Upload `app-release.aab`. If asked, upload `mapping.txt` (deobfuscation file).
4. Release notes: paste the `<en-US>` block from `docs/release-notes/<versionName>.txt` (Play "What's new", 500 characters max per language), then Save, Review release, Start rollout to internal testing.
5. Add testers (an email list) under the Testers tab and open the opt-in link on a device.
6. Check Pre-launch report and Android vitals before promoting to production.

Promoting from internal testing to production is a separate step in Play Console.
