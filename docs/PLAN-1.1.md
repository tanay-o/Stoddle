# Stoddle 1.1 plan

## Context

1.0.0 (build 36) is on TestFlight. First feedback: onboarding and circle backgrounds are loved, but a book scanned and typed in by hand couldn't be picked when creating a circle, and the shelf ended up with it twice. The user also wants a scanner that works, more imports, meaningful stats, a redesigned profile and new fonts. 1.1 delivers these.

**Decided by the user (2026-12-18)**
- (i) buttons hold the import steps; Import becomes a short list.
- The page scanner reads page number, quotes, words and total pages, for owned books.
- Fonts are picked from samples before anything changes.
- Stats: Rhythm, Depth, Each book's story. Not "Your year".
- Profile order: smaller picture, stats, current reads, calendar with reading streak, shelves. No layout options yet.
- The streak is plain: read today = 1, read again tomorrow = 2.
- Profile photos go. Photographing a book cover stays.
- Making a circle with a finished book asks whether it's a re-read.
- A shelf book added to a circle is linked at once, and moves to Reading now only if its start date is today or earlier.
- Members can suggest a book, with its dates; an admin confirms it. Everyone in the circle sees the suggestion (step 1b).
- No ML Kit: it sends usage metrics to Google ("No metrics to Google" in `docs/DEVIATIONS.md`). Android reads barcodes with ZXing (step 2) and pages with PaddleOCR (step 3). iPhone keeps Apple's own readers. The page scanner's screen, rules and storage are our own: no ready-made library fits.

**Not in 1.1:** Your year, layout choices, streak hints or glow, anything else in `docs/IDEAS.md`.

## How the work runs

Each step is built on its own, by whoever picks it up (an agent or a person), from this file.

**Every step**
1. Read `CLAUDE.md`, `docs/PLAN-1.1.md` (the decisions and your step), the README of each `src/` folder you touch, and the files named in your step. Use Node 24.
2. Work on your own branch, named below. Use a separate worktree if someone else is working in the folder. The git stash is shared, so don't use it.
3. Write the failing test first. Build only your step; put other ideas in `docs/IDEAS.md`.
4. Update `docs/DESIGN.md`, `docs/DEVIATIONS.md`, `CHANGELOG.md` [Unreleased] and the folder READMEs, and add your feature's states to the demo.
5. Run `npm run typecheck`, `npm run lint` and `npm test`. Open a PR with numbered phone checks for the user. Don't merge: PRs are merged together at the end.

**Never:** bump a version or build number, add a co-author trailer or a "generated with" line to commits or PRs (the user's standing rule, over any tool's default), name the user's phone models, add an internet call, or say a camera or mesh feature works without a run on a phone.

**Stop and ask the user** when a step says so, when a spike fails, or when a decision below doesn't fit what you find.

| Step | Branch | Needs first | Main shared files |
| --- | --- | --- | --- |
| 0 Docs | `docs/plan-1.1` | nothing; merge before the rest start | `SPEC.md` |
| 1 Circle books | `fix/circle-shelf-book` | 0 | `stores/circles.ts`, `PickBook.tsx` |
| 1b Suggest a book | `feat/suggest-book` | 1 | `stores/circle.ts`, `AddCircleBookScreen.tsx`, `notices.ts` |
| 2 Book scanner | `feat/book-scanner` | 0 | `QrScanner.tsx`, `NavDial.tsx`, `DialMist.tsx` |
| 3 Page scanner | `feat/page-scanner` | 2, 4 | `BookScreen.tsx`, `LogForm.tsx`, migration 031 |
| 4 Log gem | `feat/book-log-gem` | 0 | `BookScreen.tsx` |
| 5 Imports | `feat/imports-1.1` | 3 (for `book_quotes`) | `ImportScreen.tsx`, `importAny.ts` |
| 6 Fonts and logo | `feat/fonts-1.1` | 0, then the user's pick | `theme.ts` |
| 7 Stats | `feat/reading-stats` | 3 (quotes on the book's story) | `BookScreen.tsx`, `library.ts` |
| 8 Profile | `feat/profile-1.1` | 7 | `MeScreen.tsx`, migration 032 |
| 8b Smaller Android code (R8) | `chore/android-r8` | 0 | `android/app/build.gradle`, `proguard-rules.pro` |
| 8c Send feedback | `feat/send-feedback` | built 2026-12-19 | `index.js`, `MeNavigator.tsx`, `settingsSearch.ts`, `CLAUDE.md`, `PRIVACY.md` |
| 8d Dial label | `feat/dial-label` | built 2026-12-19 | `NavDial.tsx`, `DialMist.tsx`, `mistShader.ts` |
| 9 Demo and release | `chore/demo-1.1` | all | `demo.ts`, `CLAUDE.md` |

- Steps 1, 2, 4 and the samples in step 6 can run side by side. A step that needs an unmerged one branches from that branch and says so in its PR.
- Migration numbers are fixed: 030 is the page you set (`fix/change-page`), 031 is `book_quotes` (step 3), 032 is profile photos (step 8). All are append only.
- Only the user can do these: phone checks, the font pick, and supplying real export files for step 5.

## Steps

### 0. Write it down
Done with this file: the plan, and F11 to F16 in `docs/SPEC.md`.

### 1. Circle books come from your shelf (bug)
**Cause:** `createCircle` in `src/stores/circles.ts` calls `readCircleBook` without a `bookId`, so it always makes a new library book. The form also has no way to pick one.
- `CreateCircleScreen` and `AddCircleBookScreen`: a **From your shelf** row opens a searchable picker, and fills title, author, ISBN and pages. Typing by hand stays. A picked book without a page count asks for it, and saves it to that book too.
- Build the picker by taking the search and list out of `src/features/loans/PickBook.tsx` into a shared component; lending keeps its own rules.
- `CircleInput` gains optional `isbn` and `libraryBookId`. `isbn` already exists on the synced `BookMeta`; `libraryBookId` never leaves the phone.
- `matchLibraryBook` (`src/domain/circleBooks.ts`): match automatically on the same ISBN, or the same title and author, when the page counts agree. If the page counts differ, ask "Is this the book on your shelf?". This covers typed books and "I'm reading this".
- Duplicates already on testers' shelves are left alone; nothing is merged silently.

### 1b. Members suggest a book
A member suggests a book for the circle, and it joins once an admin confirms. Add it to the spec as F18 (F17 is Send feedback), with its collections, when it is built. It is a mesh feature: read the SDK types, the Offline Protocol skill and the spec's "SDK gotchas" first.
- **Data** (`src/domain/bookSuggestions.ts`, tested): the member writes `{ book, at }` to the `suggested` collection of their own `p.<address>` doc, under a ULID, as `shareWithCircle` does. `book` holds the title, author, ISBN, pages and dates. Bad or oversized entries are ignored. No migration.
- **Confirming** adds the circle book under the suggestion's own id, so two admins confirming apart add it once. **Declining** writes the id to a `declined` collection in the `room` doc, which only admins write. An added book beats a decline.
- **Suggesting:** members who aren't admins get **Suggest a book** where admins have Add a book: the same form, with From your shelf, the dates and a **Suggest** button. They can withdraw it while it waits.
- **Seeing it:** the circle's page lists "Suggested by {name}" with the book and dates, for everyone. Admins get **Add**, **Change First** (opens Add a book filled in) and **Decline**. The suggester sees if it was declined.
- **Telling admins:** a `book_suggestion` notice in the bell, and a local notification under the existing Requests setting.
- Once added, each reader, the suggester too, taps "I'm reading this", and step 1's matching finds their shelf copy.
- Phones on 1.0.0 don't show suggestions, but get the book once it's added.
- **Checks:** two fake phones that suggest, confirm, decline and withdraw, and two admins confirming while apart. Then a two-phone check. Demo: a waiting suggestion.

### 2. Book scanner
**Built on `feat/book-scanner`** (phone checks pending). What differs from this step is under "Book scanner" in `docs/DEVIATIONS.md`.
**Start from** `fix/android-no-metrics` (#44) while it is unmerged.
- **ZXing replaces ML Kit on Android:** `zxing-cpp` (Apache-2.0) instead of `react-native-vision-camera-barcode-scanner`, behind `qrOutput.ts`, for QR and EAN-13. First test how it gets camera frames, since the old package brought its own camera output; stop and ask if it can't be connected well. Then remove ML Kit, its entry in `react-native.config.js`, and the manifest entry that blocks its sender. Keep the build's check for the sender.
- **Shared camera:** put permission, settling, tap to focus and the light in `src/features/scan/ScanCamera.tsx`, so the page scanner uses them too.

**Faults found:** it looks only at the first barcode in view; any other barcode turns the hint red; it uses the default lens, with no tap to focus and no light; nothing tells you why it isn't reading. Reproduce on both phones first and record which of these matter.
- **Reading** (`src/features/scan/QrScanner.tsx`, `qrOutput.*.ts`): check every code in view for a valid ISBN and ignore the rest; accept after two matching reads; tap to focus; a light button; on iPhones with an ultra-wide lens use the combined camera, so it can focus close up. Joining circles uses the same component and must not change.
- **States**, as a pure, tested function in `src/domain/scanState.ts`. Words always go with the colour:

| State | Mist | Box under the camera |
| --- | --- | --- |
| Looking | usual | Point at the barcode on the back |
| Blurry, too dark, or nothing read for 4 s | amber | Hold steady / Turn on the light / Move back a little |
| ISBN read | green | ISBN 978-… |
| Asking Open Library | accent, moving | Finding your book… |
| Not a book, offline or failed | red | What happened, with Try again and Type it in |

- **Blur** is measured from small camera snapshots, kept in memory only. Spike this on both phones first. If snapshots come back empty or slow the camera, fall back to the 4 s timer and say "Can't read it yet", never "blurry".
- **Waiting:** once the ISBN is read, the camera card becomes a book-shaped placeholder with the ISBN and a gentle shimmer (still with Reduce Motion), with **Type it in** always available. The Internet question stays as it is.
- **Mist:** `DialMist` takes a height and a scan tone, so on this screen it rises to just below the box. `NavDial` uses the scan tone ahead of the sync tone while scanning.
- The box is a readable `leaf` card in `ink` with a coloured mark, not small red text.

### 3. Page scanner for owned books
**Status (2026-12-19), on `feat/page-scanner`:** `book_quotes`, `domain/pageText.ts` and the reader `modules/page-text` are built. Next is the stop for the user below, then the screen. What differs is under "Page scanner" in `docs/DEVIATIONS.md`; how to compare photos is in `modules/page-text/README.md`.
- New screen `src/features/scan/ScanPageScreen.tsx`: take one shot, read it on the phone, choose what to keep, confirm. The image is deleted straight after reading and never saved or sent.
- **Start from** `feat/book-log-gem` (step 4) with `feat/book-scanner` (step 2) merged in, while they are unmerged.
- **Text reading:** a small native module, `modules/page-text`, beside `modules/dictionary`. It gives lines with their place and confidence, so the reader can change without touching the screen. No third-party camera plugin. Say plainly when a page can't be read.
  - iPhone: Apple's Vision. Its list has Hindi and Marathi. Developers report worse results and missed lines on iOS 27, so test there.
  - Android: PaddleOCR's phone models (Apache-2.0) on ONNX Runtime (MIT): the text finder, Latin and Devanagari, about 20 MB, bundled and never downloaded. Check each converted model's source and licence, and credit them in `docs/CREDITS.md`. Tesseract is the fallback.
  - **Stop here for the user:** about 10 real pages, in English and Hindi, paperback and hardback, good and dim light. Compare mistakes, time and app size, with Tesseract on the same Android pages. The user chooses before the screen is built.
- **The photo** goes in the module's own cache folder. Native code deletes it when reading ends, also on failure, and empties the folder each time the scanner opens.
- **The screen opens over the current one**, as Log reading does, because Log reading isn't a navigation screen.
- **Page number:** suggested from the top or bottom edge (`src/domain/pageText.ts`, tested); you confirm or correct it.
- **Quotes:** tap the lines to keep, then edit before saving. New table `book_quotes` (031), because a quote can only live on a reading session today. `savedQuotes` shows both kinds together, and `bookStory` (`src/domain/readingStats.ts`, step 7) should mark both.
- **Words:** tap a word to look it up and save it to `book_words`.
- **Total pages:** scan the last numbered page to fill in a missing count, after you confirm. Never below a page already logged.
- **Where:** camera buttons in Log reading (page, Quotes, Words), the book view's Words and Quotes, and Edit book's Pages. Books not marked owned offer **Mark as Owned** first.

### 4. Log gem in the book view
In `BookScreen.tsx` the Log reading gem shows only for books on Reading now. Show it on every pile. Saving moves a book that isn't being read to Reading now, after saying so; a finished book asks whether it's a re-read, so its dates and rating are kept.

### 5. Imports
**Part 1 is built (2026-12-20)** on `feat/imports-1.1`: the list and its steps, Paste a list with a shelf for each book, Shelf's covers first with the time left, and accents from older Windows files. Fable and Apple Books are hidden (user's decision). **Part 2 waits for real files:** Readwise, LibraryThing, Libby, Kindle, and highlights as quotes. `docs/DEVIATIONS.md` has the details.

- `ImportScreen` becomes a list of sources, each row with an (i) that opens its steps and what comes across in a sheet (move `IMPORT_GUIDE` there). One **Choose files** button stays.

| Source | What's possible |
| --- | --- |
| Goodreads, StoryGraph | As today |
| Readwise | Its CSV holds highlights, not a library: books are added with their highlights as quotes |
| Fable | No export found in its help pages. The (i) says so; a Goodreads-style file of your Fable books works |
| Apple Books | No export found on iPhone. The (i) says so and points to Paste a list |
| LibraryThing, Libby, Kindle clippings | Each has a file to read |

- **Paste a list** (added while planning, for apps with no export; approved with the plan): a text box using the existing line reader in `src/domain/importAny.ts`.
- Get a real file from each service before writing its reader; exact columns aren't published. A source without a real file doesn't get its own row.
- Imported highlights are matched by text and book, so importing twice adds nothing. Files that aren't UTF-8 are read correctly too.
- Never recommend unofficial browser extensions that use someone's login.

### 6. Fonts and the onboarding logo
- **Picked (2026-12-18), from samples:** Vollkorn for all text and Young Serif for the onboarding titles, in place of Literata and the blackletter.
- `scripts/make-fonts.py` makes the files for both platforms. `type.blackletter` is now `type.ceremony`. Check clipping on small screens and at large text sizes.
- `DoneScreen`: the Stoddle logo above "You're in.", fading in with it, using the tinted `logo.png` from Welcome.

### 7. Stats
**Built on `feat/reading-stats`** (phone checks pending). What differs from this step is under "Reading stats" in `docs/DEVIATIONS.md`.
Inspired by Readwise Books (words, pace, depth, immersion, sessions), with our own plain definitions. Pure functions in `src/domain/readingStats.ts`; all from sessions already on the phone; nothing new is shared with circles. Untouched Stoddle picks never count. Too little data says "Not enough yet".

| Stat | Definition |
| --- | --- |
| Rhythm: days | Minutes by weekday over the last 12 weeks |
| Rhythm: hours | The same by time of day, from timed sessions only, since typed ones don't say when you read |
| Depth: sitting | Sessions less than 10 minutes apart count as one. Shows your usual (median) and longest |
| Depth: pace | Pages an hour in short, medium and long sittings, with at least 3 of each |
| Book's story | Page against date, with sittings, feelings and quotes marked, and a finish range from your slower and faster recent weeks |

- Rhythm and Depth live on a new **Reading stats** screen, opened from the profile's stats. The book's story goes in the book view, above today's `BookStatsGrid`.
- Charts use theme colours and `react-native-svg`, and each has a spoken summary.

### 8. Profile
**Built on `feat/profile-1.1`** (phone checks pending), to the design approved on 2026-12-19. What differs from this step is under "Me, laid out again" and "Any emoji can be your picture" in `docs/DEVIATIONS.md`.

Rebuild `MeScreen.tsx` in this order:
1. Picture at 72 pt (now 120), name, About, Bloom
2. Stats: books, finished this year, reading now; tap for Reading stats
3. Current reads: covers with progress
4. Calendar: this month, with days you read filled in, swipe for earlier months, tap a day for what you read; the streak count beside it, from the existing `streak()` in `src/domain/stats.ts`
5. Shelves, as today
6. Friends, What others see and favourites; the four old number tiles move to Reading stats

**Photos:** remove the photo choice from `PictureScreen`, `LookScreen`, `ProfileEditScreen` and the avatar code. Migration 032 returns anyone with a photo to their emoji or initials and deletes the photo. Old exports with photos still restore, without the photo. Update the permission texts, `CLAUDE.md` and the in-app privacy page.

### 8b. Shrink and obfuscate the Android code (R8)
**Deadline: February 2027.** Play Console (seen 2026-12-18) marks the release "Needs attention: DEX code optimisation is below our threshold", with obfuscation at 1%. Under 25% in any category may affect the app's visibility and publishing on Google Play. This must reach Play by then, even if the rest of 1.1 is late.
- **Cause:** `enableProguardInReleaseBuilds` is `false` in `android/app/build.gradle`, so R8 doesn't run on release builds. Turn it on.
- **Keep rules:** start with the rules the libraries ship (the mesh SDK has a `consumer-rules.pro`). Add to `proguard-rules.pro` only what a real failure needs, with a comment saying why. No blanket `-keep` or `-dontobfuscate`, which would bring the percentage back down.
- **Crash reports:** check that the release bundle carries R8's `mapping.txt`, so Play can show readable stack traces.
- **Checks:** R8 can break code that only release builds run, and Jest can't see it. Install a release build on an Android phone and go through launch, the database, scanning, notifications, Look up, import and export, then a two-phone mesh check. Steps that add native code later (3) repeat this for their part.
- **Done when** Play Console shows every category at 25% or more for the uploaded bundle. Only the user can check this.

### 8c. Send feedback
**Built 2026-12-19 on `feat/send-feedback`**, after the user approved the mock-up. Testers have no way to write to us from the app. Settings → Feedback is about haptics, and Report is for reporting a person.

**What the reader sees:** a **Send feedback** page under Settings → General, also found by Settings search ("feedback", "bug", "problem", "crash", "contact").
1. **Google Play** (Android only): "Private during the test". Opens Stoddle's page in the Play Store. During the closed test, what testers write there is private. Once the app is public, reviews are public and the line under the row says so.
2. **Email**: opens a draft to `feedback@getdankat.com` (`FEEDBACK_EMAIL` in `src/config.ts`) in the reader's mail app with the app version and build, phone model and system version at the foot. With no mail app, an alert shows the address, with **Copy**.
3. **GitHub**: opens the repository's issues page. "Public, needs a GitHub account."

iPhone shows Email and GitHub. TestFlight already has its own feedback for testers, with screenshots.

**After a crash:** the next launch asks once, "Stoddle closed unexpectedly. Send a report?", with **See Report** and **Not Now**. It waits until onboarding, the launch animation and any walkthrough are over. See Report shows the exact text; **Email** there opens it as a draft. Either answer deletes the saved report.

**How**
- `src/domain/feedback.ts`: pure functions for the draft, the crash text and its cleaning. Share the `mailto:` building with `src/domain/report.ts`.
- `src/stores/crashReport.ts`: a handler set in `index.js` with `ErrorUtils.setGlobalHandler`, release builds only. For a fatal error it saves one report on the phone, then always calls the handler that was there before, so the app still crashes as usual and Android vitals still counts it. The save must finish before the app closes: use op-sqlite's `executeSync` on `kv`. A failed save is ignored.
- The report holds the error's type, message and stack, the time, and the app and system versions. Cleaning removes `off1…` addresses, email addresses, file paths and quoted text, since a message can hold a book's title or a name. Limit the stack to about 1,500 characters: long `mailto:` links fail in some mail apps.
- Release stacks are only positions in the bundle. Add a step to `docs/RELEASING.md` to keep each build's Hermes source map, outside git, so they can be read.
- Reset this phone deletes the saved report. Exports never hold it.

**Limits:** this catches errors in our JavaScript. Crashes in native code, such as the mesh SDK or Skia, and freezes aren't caught; Android vitals and TestFlight cover those.

**Not used**
- *Google's in-app review card:* Google says not to open it from a button, limits how often it shows, and it adds a Google library. Opening the Play Store page needs neither.
- *Google Forms:* easy for testers, but it hands their answers to Google and is one more inbox.
- *Crashlytics, Sentry and the like:* they send data on their own, against "What may leave the phone".

**Rules to change with it:** `CLAUDE.md` ("Handed to another app"), `PRIVACY.md`, About's "What leaves your phone", `SUPPORT.md`, and a new F17 in `docs/SPEC.md`. In each: the app sends nothing itself, and a crash report stays on the phone unless the reader emails it.

**Only the user can do these**
- Done 2026-12-19: `feedback@getdankat.com` exists, so feedback stays apart from reports about people. Still to check: a test email sent to it arrives.
- In Play Console, put that address in the closed test's feedback field. Testers see it on the opt-in page. This works now, without a new build.

**Tests:** the draft's text and encoding; cleaning addresses, emails, paths and quoted titles; the length limit; the earlier handler is called even when saving fails; asked once only, and never during onboarding.
**Demo:** a sample crash report, so the question and its page can be seen without a crash.
**Phone checks, both platforms, release build:** each row opens the right place; a closed tester can leave private feedback from the Play Store page; no mail app set up; a forced crash (test build only) is offered on the next launch and not again.

### 8d. The tab's name on the open dial
**Built 2026-12-19 on `feat/dial-label`**, to the mock-up the user approved: the mist rises behind the name instead of a panel (`docs/DEVIATIONS.md`).

Asked for by the user on 2026-12-19. While the dial is held or turned, the name of the tab you're on sits too near the middle of the screen, straight on top of the page, so it is hard to read over a cover or text.
- Move the name down, so it sits just above the dial's fan, and above a screen's own gems (the secondary nav) when they show.
- Give it a background that covers the page behind it, so it reads over anything, in light and dark.
- Show the user a design before building it.
- **Check** it over covers and over text, on a screen with its own gems and one without, at the largest text size, and on both platforms.

### 9. Demo and release
- Check the steps together: each one added its own demo states, so this fills the gaps. Demo: sessions at varied times and lengths, a broken and a running streak, quotes from pages, an owned book with no page count, a circle made from a shelf book. Use a new `kv` mark so phones that already ran the demo get it.
- Update `CLAUDE.md`'s "What may leave the phone": page scans are read on the phone and deleted, and no profile photos exist. Export and restore cover `book_quotes`.

## Next: mock-up for 1.2, doodled pages kept with a book

Asked for by the user on 2026-12-20, for another session to do. **Only the mock-up is next. The feature is 1.2, isn't part of the 1.1 release, and is built only after the user's clear yes to the design.** The idea is "Things kept with a book" in `docs/IDEAS.md`.

**Decided by the user:** a book keeps its doodled pages, and the reader can share them when lending it. Only for a book they prove they have, by scanning it. The pages are linked to the book on the shelf, with no label to stick in. It is not a library card: no list of past readers and no signing.

**The mock-up shows**, in light and dark, in a private design artifact:
1. The book view with its doodled pages: none yet, a few, and many; and one page opened, with Remove.
2. Adding a page: scan the book if it hasn't been scanned, photograph the page, crop it, keep it.
3. Lending: choosing which pages go with the loan, none chosen at first.
4. The borrower's view of the pages, and Give back with pages of their own, saying that they may be passed on.

**To settle with the user from the mock-up:** how many pages a book can hold, whole page or crop, and whether a borrower's pages can be passed on.

**Before building:** agree the exception to "page scans are deleted" and "photos never travel", then change `CLAUDE.md`, `PRIVACY.md` and the spec. It reuses the page scanner's camera (step 3) and needs a two-phone check.

## Verification

- `npm run typecheck`, `npm run lint` and `npm test` on every PR. New tests: one shelf entry after creating a circle from a shelf book; ISBN choice among several barcodes; every scan state; page number finding; each import from a real, anonymised file, imported twice; stats across midnight and time zones; migrations 031 and 032; restoring an old export.
- **By hand on both phones** (numbered steps in each PR): 10 books scanned in good light, dim light, close up and shiny; count how many read and how fast, before and after step 2. Scan pages in a paperback and a hardback. Check joining a circle by QR still works.
- **Two phones, one still on 1.0.0:** create a circle from a shelf book, join, and confirm both see the book and its cover once.
- Check every changed screen in light and dark, at the largest text size, with Reduce Motion and a screen reader.

## Risks

- Blur detection and text reading need real phones; simulators can't show either.
- Android page reading makes the app larger: the models and ONNX Runtime. Measure the size, and note it in `docs/DEVIATIONS.md`. Curved or dim pages may read badly, so test before building the screen.
- R8 can remove or rename code that native modules find by name, which shows only in a release build on a phone (step 8b).
- Fable and Apple Books may stay "paste a list" only.
