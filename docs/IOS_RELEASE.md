# iOS release

The iOS project lives in `ios/` (Swift Package Manager, no CocoaPods). Version
1.0.10, build 11, bundle id `com.wellmindly.app`, minimum iOS 15.

## One-time setup (owner)

Apple Developer / App Store Connect
1. Register the App ID `com.wellmindly.app` with the **Sign in with Apple** capability.
2. Create the app record in App Store Connect with the same bundle id.
3. Create an App Store Connect API key (App Manager role) for Codemagic.
4. Google Cloud Console: create an **iOS** OAuth client for `com.wellmindly.app`. Keep its client ID.

Codemagic
5. Teams > Integrations: add the App Store Connect API key, named `wellmindly_asc`.
6. Add a variable group `wellmindly_ios` with `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID` (web client ID) and `VITE_GOOGLE_IOS_CLIENT_ID` (the iOS client ID from step 4).
7. Add this repo as an app and select `codemagic.yaml`. Run the `ios-testflight` workflow.

The workflow writes the reversed iOS client ID into `Info.plist` (the repo holds the placeholder `REVERSED_CLIENT_ID`) and uploads to TestFlight.

## On a Mac (first run, then once per release)
1. `npm ci --legacy-peer-deps && npm run build && npx cap sync ios && npx cap open ios`.
2. Replace `REVERSED_CLIENT_ID` in `ios/App/App/Info.plist` with `com.googleusercontent.apps.<id>` (local builds only, do not commit it if you prefer Codemagic to set it).
3. Select your team under Signing & Capabilities, build on a device, check safe areas, keyboard and sign-in.
4. Confirm `PrivacyInfo.xcprivacy` is listed under Build Phases > Copy Bundle Resources.

## App Store Connect
- App Privacy labels must match `ios/App/App/PrivacyInfo.xcprivacy`: email, name, user ID and user content (check-ins, quiz results) linked to the user for app functionality; product interaction for analytics, not linked. Not used for tracking. Decide whether check-in answers count as Health data.
- Privacy policy URL, support URL, screenshots, age rating, review notes with a test account.

## Icons and splash
Generated from `assets/icon.png` (512 px, upscaled to the required 1024 px) and the Android splash logo. For a sharper store icon, drop a 1024 px master over `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (no transparency).
