# iOS release (owner, on a Mac)

The iOS app is the same React build as the web and Android apps, wrapped by
Capacitor 8 in `ios/` (Swift Package Manager, no CocoaPods). Nothing in this repo
or in CI signs or uploads it. These are the owner's steps; none of them submits
the app for review until you choose to.

Current values (keep them in step with `android/app/build.gradle`; Codemagic
checks the version and takes the build number from `versionCode`):

| | iOS | Android |
|---|---|---|
| Bundle id / applicationId | `com.wellmindly.app` | `com.wellmindly.app` |
| Display name | WellMindly | WellMindly |
| Version | `MARKETING_VERSION` 1.0.12 | `versionName` 1.0.12 |
| Build | `CURRENT_PROJECT_VERSION` 13 | `versionCode` 13 |
| Minimum OS | iOS 15 | Android 7 (API 24) |

Every PR compiles the app for the iOS Simulator, unsigned (`ios-simulator` job in
`.github/workflows/ci.yml`). A green job means the project builds; it does not
prove signing, Sign in with Apple or Google sign-in work on a device.

## 1. Apple Developer Program (organisation), once

Enrol as an organisation so the store shows the company, not a person.

1. On the Mac, sign in at developer.apple.com/programs/enroll with the Apple
   Account that will own the team (use a company address, with two-factor
   authentication on).
2. Choose **Organization**. Legal entity: **WELL MINDLY PORTAL L.L.C.**,
   D-U-N-S number **571257496**. The legal name, address and phone must match
   the D-U-N-S record exactly; if Apple says they differ, fix the record with
   Dun & Bradstreet first (this can take a few days).
3. Give a company website (wellmindly.com) and a work email on that domain.
   Apple calls the listed phone number to verify you can sign for the company.
4. Pay the annual fee (USD 99). Approval usually takes 1 to 7 days.
5. Note the **Team ID** (Membership details). It is not secret, but leave it
   out of the repo: Xcode stores it locally when you pick the team.

## 2. Identifiers and keys (developer.apple.com > Certificates, IDs & Profiles)

1. **Identifiers > +  > App IDs > App**: Bundle ID explicit `com.wellmindly.app`,
   description "WellMindly". Capabilities: tick **Sign in with Apple**
   (Enable as a primary App ID). Nothing else is needed (no push, no
   associated domains yet).
2. **Keys > +**: name "WellMindly Sign in with Apple", tick **Sign in with Apple**,
   configure it for the primary App ID above, download the `.p8` once and store
   it in the password manager. Note the **Key ID**. The backend uses this key to
   revoke Apple tokens when a student deletes their account (App Store
   guideline 5.1.1(v)); see section 7.
3. Google Cloud Console (same project as the web and Android OAuth clients):
   **APIs & Services > Credentials > Create OAuth client ID > iOS**, bundle ID
   `com.wellmindly.app`. Keep the client ID
   (`<digits>-<letters>.apps.googleusercontent.com`).

## 3. Build and run on a device

Needs Xcode 26 or newer (Capacitor 8), Node 22, and an iPhone with Developer
Mode on (Settings > Privacy & Security > Developer Mode).

    git checkout main && git pull
    npm ci --legacy-peer-deps
    # Build variables in .env.production.local (git-ignored, never commit):
    #   VITE_API_URL=https://api.wellmindly.com/api
    #   VITE_GOOGLE_CLIENT_ID=<web client id>
    #   VITE_GOOGLE_IOS_CLIENT_ID=<iOS client id from 2.3>
    npm run build
    npx cap sync ios
    npx cap open ios

In Xcode:

1. Select the **App** project > **App** target > **Signing & Capabilities**.
   Tick *Automatically manage signing* and choose the WellMindly team. Xcode
   creates the development certificate and profile. Do not commit the
   resulting `DEVELOPMENT_TEAM` change if you would rather keep the repo
   team-neutral (Codemagic sets signing itself).
2. Check **Sign in with Apple** is listed under capabilities (it comes from
   `App/App.entitlements`).
3. In `App/Info.plist`, replace `REVERSED_CLIENT_ID` with
   `com.googleusercontent.apps.<the part of the iOS client ID before .apps.googleusercontent.com>`.
   This is what returns Google sign-in to the app. Keep the change local; the
   Codemagic workflow writes it on each build.
4. Pick your iPhone and press Run. Check, at least:
   - sign in with email, with Google, and with Apple (first time and again
     after signing out);
   - the crisis strip and `/crisis`: tap a helpline number, the phone app must
     offer the call;
   - the bottom bar, sheets and the WriteMindly composer sit clear of the home
     indicator and the keyboard; the notch never covers the header;
   - Privacy and Terms links open in Safari, not inside the app;
   - delete account (Profile) works and signs you out.

## 4. App Store Connect record

appstoreconnect.apple.com > **Apps > + > New App**:

- Platform iOS, name **WellMindly** (or the store name you choose; the 30-character
  limit applies), primary language English, bundle ID `com.wellmindly.app`,
  SKU e.g. `wellmindly-ios`, full access.
- **App Information**: category Health & Fitness or Education (pick one and keep
  it consistent with Google Play), content rights (no third-party content),
  age rating questionnaire (answer the medical/treatment information and
  user-generated content questions honestly: TalkMindly notes are user content
  with moderation and reporting).
- **Privacy Policy URL** `https://wellmindly.com/privacy`, support URL
  `https://wellmindly.com/contact`.
- **Account deletion**: the app deletes accounts in-app (Profile > Delete
  account) and at `https://wellmindly.com/delete-account`. Say so in the review
  notes.

## 5. App Privacy ("nutrition labels")

They must match `ios/App/App/PrivacyInfo.xcprivacy` and the privacy policy.
Answer **Data is collected**, **not used for tracking**:

| Data type | Linked to the user | Purpose |
|---|---|---|
| Contact info: Email address | Yes | App functionality |
| Contact info: Name | Yes | App functionality |
| Identifiers: User ID | Yes | App functionality |
| User content: Other user content (check-ins, quiz answers, chat and notes) | Yes | App functionality |

The app collects no usage data for analytics: it loads neither Google Analytics
nor Microsoft Clarity and asks no analytics question (since 1.0.12), so do not
list "Usage data" or the Analytics purpose.

Decide with care whether check-in and quiz answers are **Health & Fitness >
Health** data; if you list them as such, add the same type to
`PrivacyInfo.xcprivacy` in a PR so the two agree. Do not claim HIPAA or FERPA
compliance anywhere in the listing.

## 6. TestFlight (internal testing first)

Either path works; Codemagic needs no Mac.

**Xcode**: set the build number (`CURRENT_PROJECT_VERSION`) higher than any
earlier upload, choose *Any iOS Device (arm64)*, **Product > Archive**, then in
the Organizer **Distribute App > App Store Connect > Upload**. After processing
(10 to 30 minutes) answer the export compliance question: the app uses only
standard HTTPS, and `ITSAppUsesNonExemptEncryption` is already `false` in
`Info.plist`, so it is not asked again.

**Codemagic** (`codemagic.yaml`, workflow `ios-testflight`):
1. App Store Connect > Users and Access > Integrations > App Store Connect API:
   create a key with the App Manager role; download the `.p8`.
2. Codemagic > Teams > Integrations: add that key, named `wellmindly_asc`.
3. Variable group `wellmindly_ios` with `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`,
   `VITE_GOOGLE_IOS_CLIENT_ID`.
4. Add the repo, select `codemagic.yaml`, start `ios-testflight`. It builds,
   signs with a profile it manages, sets the build number to the Android
   `versionCode` (`scripts/ios-version.mjs`) and uploads to TestFlight. It does
   not submit for review. The build stops if `versionName` and
   `MARKETING_VERSION` differ, so bump both in the release PR. App Store Connect
   refuses a build number it has already seen for a version, so a second
   upload of the same release needs a new `versionCode` first, as on Play.

In TestFlight add yourself and the team as **internal testers**, install with
the TestFlight app and repeat the checks from section 3. External testers need
a short Beta App Review; that is still not a store submission.

## 7. Before you ever press "Submit for Review"

- Backend: Sign in with Apple tokens are verified against the bundle id
  (`APPLE_BUNDLE_ID`, default `com.wellmindly.app`), so sign-in works today.
  Token **revocation on account deletion** (guideline 5.1.1(v)) is implemented
  in wellmindly-backend PR #2 (open). Before submission it needs a rebase and
  merge, its database migration run on production, and `APPLE_TEAM_ID`,
  `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY` (the `.p8` from 2.2) set in the Elastic
  Beanstalk environment. The app already sends the authorization code it needs.
- Review notes: a demo student account (email and password) that is not a real
  student, and a line that Google and Apple sign-in are both offered.
- Screenshots: 6.9" and 6.5" iPhone, plus 13" iPad because the app runs on
  iPad (`TARGETED_DEVICE_FAMILY = 1,2`). Use QA data only.
- App icon: `AppIcon-512@2x.png` is upscaled from the 512 px Android master.
  Replace it with a 1024 x 1024 export from the design source (no
  transparency, no rounded corners) for a sharp store icon.
