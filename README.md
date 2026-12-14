# Stoddle — Offline Book Club & Reading Log

An open-source app for iOS and Android: a personal reading log, and reading circles that read books together. Phones sync directly over Bluetooth, Wi-Fi Direct and local Wi-Fi. There is no account, no server and no internet requirement.

- **Your library:** five shelves (Reading now, Reading next, Want to read, Finished, Didn't finish) plus custom lists, add books by barcode or search, import from Goodreads or StoryGraph, log pages and minutes or run a timer, ratings, reviews and stats.
- **Circles:** join by QR code, read one or more books together, choose which profile each circle sees, a chat per book with a spoiler guard, a leaderboard within the circle, meetups with RSVP and check-in.
- **People, messages and friends:** an inbox for circle and nearby direct messages, up to five reader profiles (each with its own look, reading details and visibility switches), and in-person friendships with renewal and review.
- **Bloom and cover unlocks:** points earned by reading, spent on sealed edition cover pulls.
- **The nav dial:** hold, turn and release, with gems you earn and arrange.

Book details and covers come from Open Library, only when you allow it; nothing else goes to the internet. Version 1.0.0, the first public version, goes to testers through TestFlight first. The design is in `docs/SPEC.md` and `docs/DESIGN.md`; the history is in `CHANGELOG.md`.

## Building

Requirements:

- Node.js 24 (React Native 0.88 supports `^22.13.0 || ^24.3.0 || >=26.0.0`, not Node 25)
- Xcode and CocoaPods, for iOS
- Android SDK platform 37.0, build-tools 37.0.0, NDK 27.1.12297006 and Java 17, for Android
- Physical phones to test anything over Bluetooth

Steps:

```bash
npm install
cd ios && pod install && cd ..
npm run ios       # or: npm run android
```

For Android, set `ANDROID_HOME` to your SDK folder. For iOS on a phone, choose your signing team in Xcode first.

Checks: `npm run typecheck`, `npm run lint`, `npm test`.

## Privacy and support

Stoddle's makers collect no data: see `PRIVACY.md`. For help or to report a bug, see `SUPPORT.md`.

## Licence

AGPL-3.0-or-later. See `LICENSE`.

The name "Stoddle" and the logo are reserved trademarks and are not covered by the AGPL (its section 7(e)). Builds you distribute need their own name and icon. See `TRADEMARKS.md`.
