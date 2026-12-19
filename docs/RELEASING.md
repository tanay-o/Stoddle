# Releasing

This file covers how versions, build numbers and tags are named, and the steps to send a build to testers or a store. These rules start with 1.0.0 (user, 2026-11-18). Past versions are listed in `CHANGELOG.md`; none of them is tagged.

## Names

| Thing | Where | Rule |
| --- | --- | --- |
| App version | `package.json`, `versionName` in `android/app/build.gradle`, `MARKETING_VERSION` in the Xcode project | `major.minor.patch`, numbers only, because Apple refuses a suffix such as `-beta`. Bump it when a release starts, not for each upload. Major is for a change readers notice in how the app works, or for data an older app can't read. Minor is for new features. Patch is for fixes. |
| Build number | `versionCode`, `CURRENT_PROJECT_VERSION` | One integer for both platforms. It goes up by 1 for every build given to testers or a store, and never resets. Build 14 was 0.9.1. |
| Git tag | the commit a build was made from | `vX.Y.Z-beta.N` for each tester build, and `vX.Y.Z` on the build promoted to the stores. Tags are annotated, with the build number in the message: `git tag -a v1.0.0-beta.1 -m "1.0.0 beta 1 (build 15)"`. |
| Database version | `PRAGMA user_version`, set by `src/data/schema.ts` | The number of migrations in `src/data/migrations/`. Forward only. Mention a new migration in the changelog. |
| Mesh message format | `ChatEnvelope.v` in `src/domain/types.ts` | Stays at 1 while new fields are optional. Raising it means older phones drop those messages, which counts as a major change. |

`__tests__/version.test.ts` fails when the iOS and Android versions or build numbers differ. Change them with `scripts/bump-version.sh`, never by hand.

Milestones (M0 to M6 in `docs/SPEC.md`) end at 1.0.0. After that, plans and device-test sections are named by version, for example `docs/PLAN-1.1.md`.

## 1.0.0 is the first public version

Testers get beta builds of 1.0.0 through TestFlight, and later Play closed testing: 1.0.0 build 34, 35 and so on, tagged `v1.0.0-beta.1`, `beta.2`. The build the testers approve is promoted to the App Store and Google Play as 1.0.0, without a rebuild, and is tagged `v1.0.0`. The 0.9.2 work is part of 1.0.0.

## Mixed versions in a circle

The people in a circle update at different times, so a newer app must read whatever an older app wrote to the mesh. New fields are optional and get a default when missing. A field is never renamed or reused. Each release that changes what goes over the mesh needs a two-phone check with one phone still on the previous version, and that check goes in the pull request and the TestFlight "What to test" note.

## Sending a build to testers

1. Run `scripts/bump-version.sh --build`. At the start of a new release, run `scripts/bump-version.sh X.Y.Z` instead.
2. Move the changes under `[Unreleased]` in `CHANGELOG.md` into a section for this version and build.
3. Run `npm run typecheck`, `npm run lint` and `npm test`, and the two-phone checks listed in the pull requests since the last release, on both phones.
4. For the build meant for everyone, turn on `PLAY_REVIEWS_PUBLIC` in `src/config.ts` before building it. The approved build is promoted without a rebuild, and its Send feedback page would otherwise say that what people write on Google Play is private.
5. Commit, push and tag `vX.Y.Z-beta.N`, then push the tag.
6. Upload the iOS build to TestFlight and the Android build to Play closed testing, both from the tagged commit.
7. Keep both source maps (below).
8. Paste the changelog section into TestFlight's "What to test" and Play's release notes.

## Source maps, to read crash reports

A crash report holds only places in the bundle, such as `index.android.bundle:1:482913`. Only the source map made with that same build turns them into lines of code, so keep both for every build, in a folder outside the repo named by version and build number. Never commit them.

- **Android:** after `bundleRelease`, copy `android/app/build/generated/sourcemaps/react/release/index.android.bundle.map`.
- **iOS:** add `SOURCEMAP_FILE=/path/outside/the/repo/main.jsbundle.map` to the `xcodebuild archive` command, or as a build setting. Without it no map is written.

To read a report, save its text to a file and run `npx metro-symbolicate /path/to/the.map < report.txt`. Delete the report once the bug is fixed.

## Android upload key

Play App Signing holds the key Play signs the app with; whoever releases uploads builds signed with their own upload key, kept outside the repo with a backup of it and its password somewhere safe. Nothing secret is in the repo, and the password is never written to a file.

One-time setup:

1. Make a keystore outside the repo: `keytool -genkeypair -v -keystore /path/outside/the/repo/upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`, and make it readable only by you (`chmod 600`).
2. Name it in `~/.gradle/gradle.properties` (no password there):

   ```
   STODDLE_UPLOAD_STORE_FILE=/path/outside/the/repo/upload.jks
   STODDLE_UPLOAD_KEY_ALIAS=upload
   ```

3. Give the build the password, one of two ways:
   - **macOS (preferred):** `security add-generic-password -a "$USER" -s stoddle-upload-key -T "" -w` (it asks for the password twice). `-T ""` trusts no app with the entry, so every read shows a macOS prompt; without it, any script running as you could read the password silently. Another entry name goes in `STODDLE_UPLOAD_KEYCHAIN_SERVICE` in `gradle.properties`.
   - **Any system, or CI:** the `STODDLE_UPLOAD_PASSWORD` environment variable, filled from your password manager or the CI's secret store for that one command. Never put it in a file or your shell history.

`android/app/build.gradle` asks for the password only when a release task runs. With the Keychain, macOS asks each time: click **Allow**, never **Always Allow** (that trusts `security` for good and removes the prompt), and **Deny** any prompt you didn't start with a release build. If Always Allow was clicked, delete the entry (`security delete-generic-password -s stoddle-upload-key`) and add it again. A release build with the keystore named but no password stops with an error. Without `STODDLE_UPLOAD_STORE_FILE`, release builds are signed with the public debug key: they install on a phone, but Play refuses them.

Build the upload with `cd android && ./gradlew bundleRelease`; the file is `android/app/build/outputs/bundle/release/app-release.aab`. A lost upload key is replaced through Play Console's upload key reset, which takes days.

## Promoting to the stores

1. Tag the approved beta's commit `vX.Y.Z` and push the tag.
2. Submit that same build for App Store review and promote it to production on Play.
3. Make sure the source for every shipped build is public (AGPL).

## Play publishing from the terminal

`scripts/play.mjs` uploads Android builds to Play's testing tracks through the Google Play Developer Publishing API, with Node's own modules only. It publishes the `applicationId` in `android/app/build.gradle`, so a fork publishes its own app.

One-time setup (all free):

1. In Google Cloud, make a project, enable the **Google Play Android Developer API**, and create a service account with no Cloud roles. Create a JSON key for it.
2. In Play Console, **Users and permissions → Invite new users**: the service account's email, with your app only and the least it needs: view app information, release to testing tracks, manage testing tracks and tester lists, and manage store presence. Never production releases or admin, so a stolen key can't publish to the public store.
3. Keep the key off disk, one of two ways, then delete the downloaded file (`rm`, not the Bin):
   - **macOS (preferred):** `security add-generic-password -a "$USER" -s stoddle-play-publisher -T "" -w "$(base64 -i KEY.json)" && rm KEY.json`. `-T ""` makes macOS ask before every read: click Allow, never Always Allow. Another entry name goes in the `PLAY_KEYCHAIN_SERVICE` environment variable.
   - **Any system, or CI:** the `PLAY_SERVICE_ACCOUNT` environment variable holding the base64 key, from your password manager or the CI's secret store, for that one command.

Commands:

- `node scripts/play.mjs check` shows each track's releases and changes nothing.
- `node scripts/play.mjs upload android/app/build/outputs/bundle/release/app-release.aab --track internal --notes "..."` uploads and rolls out. `--track alpha` is Closed testing; `--draft` leaves the release for Play Console.

To replace the key, create a new one in Google Cloud, delete the old one there, and store the new one the same way (on macOS, `security delete-generic-password -s stoddle-play-publisher` first). Play wants an app's first upload made by hand in Play Console, and the API can't fill in the app content forms or make the first production release: those stay in the browser.

## Not set up yet (see `docs/SPEC.md` M6)

Offline Protocol needs no store setup (checked 2026-12-14): Stoddle uses only `@offline-protocol/mesh-sdk`, whose `appId` is a stable name and not a portal registration. The developer portal's apps, production mode and signing fingerprints are for Offline ID sign-in, which Stoddle doesn't use, and the SDK makes no licence checks and calls no server with the internet and Nostr transports off. App Store distribution does depend on the SDK's licence: see its `LICENSE-COMMERCIAL.md` and licensing FAQ.

Before the first TestFlight upload:

- App Store Connect: the store name and subtitle (30 characters each at most), the App Privacy label and the age rating. The privacy policy is `PRIVACY.md` and support is `SUPPORT.md`.
- Export compliance: `Info.plist` leaves out `ITSAppUsesNonExemptEncryption` (2026-12-15). Set to true, Apple also needs `ITSEncryptionExportComplianceCode`, which App Store Connect issues only for uploaded documentation (a CCATS or the French declaration); Stoddle needs neither, so an upload with true alone fails with error 90592. Answer the encryption questions under Manage on each build in TestFlight instead: Yes, standard algorithms, not in France. Stoddle is not offered in France (user, 2026-12-15). The mesh SDK encrypts messages between members end to end with MLS (RFC 9420: ChaCha20-Poly1305, AES-GCM, HPKE, Ed25519), which Apple's exempt answers don't cover (the SDK's `EXPORT.md`). Its encryption is standard, not proprietary. The SDK's TLS client serves only its telemetry, which Stoddle never turns on; Open Library lookups use the system's HTTPS. Answer App Store Connect's questions on that basis, and keep up whatever follows from them: for mass-market encryption, a self-classification report to the U.S. BIS each February 1; for open source, the one-time notice of the repository's address to BIS and the NSA (EAR §742.15(b)); for France, a declaration to ANSSI before France is added. Not legal advice.

Before Google Play:

- The Data safety form, and the foreground service declaration for the SDK's `connectedDevice` service.
- Raising `targetSdkVersion` to 37 (Android 17) means declaring and requesting `ACCESS_LOCAL_NETWORK` before the mesh starts (SDK `mesh-networking` skill). Stoddle targets 36.

After launch:

- The iOS team in a gitignored `ios/Signing.local.xcconfig` (today it goes on the `xcodebuild` command line).
- R8 for Android release builds: Play wants it by February 2027, see step 8b of `docs/PLAN-1.1.md`.
- Removing `console` calls from release bundles.
- CI on every PR, and a script for the TestFlight upload like `scripts/play.mjs`.
- A migration test from every past database version, and refusing a database newer than the app.
