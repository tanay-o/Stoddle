# Stoddle

Open-source React Native app for iOS and Android where reading circles track a book together over `@offline-protocol/mesh-sdk`. v1 is nearby only. `docs/SPEC.md` is the source of truth.

## Status

- `main` is 1.2.0. Build 39 (tag `v1.2.0-beta.1`) was uploaded on 2026-12-28 to App Store Connect, for TestFlight, and to Google Play's Closed testing. The next build is 40. Builds go to testers through TestFlight, and the approved build is promoted to the App Store. The betas are the phone test.
- `CHANGELOG.md` has what each version holds, `docs/IDEAS.md` what is parked, and `docs/DEVIATIONS.md` every change to the spec and why.
- Each folder under `src/` has a README for whoever works there.
- Rooms are called circles in the app and the code.

## Setup

- Use Node 24 (`/opt/homebrew/opt/node@24/bin` on this Mac). React Native 0.88 does not support Node 25.
- Versions, build numbers, tags and `CHANGELOG.md` follow `docs/RELEASING.md`. Features take a minor version, fixes a patch. Change versions only with `scripts/bump-version.sh`.

## Commands

Run all three before calling a task done. A task with failing checks is not done.

- `npm run typecheck`
- `npm run lint`
- `npm test`

Run the app with `npm run ios` or `npm run android`.

## Folder rules

Imports point downward: `features/` to `stores/` to `domain/`, `data/` and `mesh/`.

- Only `src/mesh/` imports the SDK. Everything else uses the `MeshService` interface.
- Only `src/notify/` imports `react-native-notify-kit`, and never passes it a web address: it would download it.
- `src/domain/` is pure TypeScript with tests: no React, SDK, SQLite or other I/O. `now` and `timeZone` are always parameters.
- Use `import type` for types.

## Look and name

- Every word a reader sees or hears follows `docs/VOICE.md`.
- The layout follows Apple's design on both platforms. Every colour, radius, padding and text style comes from `src/ui/theme.ts`.
- The app is Stoddle, app ID `com.dankat.stoddle`. The name and the logo are reserved (`TRADEMARKS.md`). `scripts/make-icons.sh` makes every icon from `assets/brand/logo.png`.

## Rules

- SDK types win. Before calling an SDK method, read the types in `node_modules/@offline-protocol/mesh-sdk` and the React Native guide. Record any disagreement with the spec in `docs/DEVIATIONS.md`.
- Build one feature at a time. A mesh feature needs a two-phone check, written in its pull request as numbered steps, for a human to run on phones.
- Do not invent features. Put anything not in the spec in `docs/IDEAS.md`.
- Do not change the locked decisions in the spec without asking.
- Every source file starts with `// SPDX-License-Identifier: AGPL-3.0-or-later`.
- Bluetooth needs physical devices. Use `FakeMeshService` on simulators, and never claim a mesh feature works without a device run.
- Re-read "SDK gotchas" in the spec before every milestone.
- Commit each step on its own and push it. Never commit secrets, signing material, device IDs, real `off1…` addresses or personal emails. `scripts/check-sensitive.sh` refuses them through the hooks in `.githooks/`, which `npm install` switches on. Xcode adds `DEVELOPMENT_TEAM` to `project.pbxproj` when you sign locally: keep those lines out of commits.

## What may leave the phone

Nothing leaves the phone except what this section allows. Add no other internet call. `docs/DEVIATIONS.md` records when and why each item was decided.

Always:

- Keep the SDK's internet and Nostr transports off, and never call `enableTelemetry`.
- Keep app data out of cloud backups and device transfers.
- There are no profile photos: a picture is initials, up to three letters of your own, or an emoji.
- A scanned page is read on the phone (`modules/page-text`) and its photo is deleted straight after, also when reading fails. It is kept only when the reader picks **As a photo** in Add to your copy, or **Photo of a page** inside the book: the straightened page then stays on the phone, in the app's database and the reader's own export. It is sent only as a page the reader ticks when lending or giving back that book (below).
- A front cover scanned for its title, when Open Library doesn't know the barcode, is read on the phone too. The file it is read from is deleted straight after; the straightened photo stays as the book's cover and the copy's front, like any cover the reader photographs.

### Over the nearby mesh

- Circle data goes to the circle's members. A circle book's printed size (height, width and thickness, from a library's record) goes with it, and so does a suggested book's. A circle book's cover, whatever its source (Open Library, an opened edition, a photo), goes to them as an SDK data attachment, late joiners included.
- An admin's photos of their own copy (front, spine, back) go to a circle's members as attachments only when the admin adds that book and says yes, asked each time. They then come to every member's phone by themselves. Where the copy came from never goes. Between friends, a copy's photos go only with a loan.
- A member's suggestion goes to the circle's members: the book, its dates and its cover. When they own the book, their photos of its front, spine and back go with it (the form says so), and come to every member's phone by themselves. They leave those phones when the suggestion is withdrawn. A copy a friend lent them never does.
- Messages and friend data go only to the nearby people you message or add as friends.
- Visible nearby (**Let people nearby find me**) is a switch in setup, on at first there. Off, the phone isn't announced over Bluetooth, so others can't find it; it still looks for them while sync is on, and a Stoddle phone it connects to learns its address. The first Start sync asks once if it is off and was never chosen. A phone set up before 1.2 keeps what it had, and Reset settings turns it off. When on, it sends phones in range that don't know you yet a hello with one profile's name, emoji or letters, and colour. Nothing else goes to strangers.
- Lending sends the friend the book's details, its printed size too, and the loan's state, and once they accept, the copy's front, spine, back and condition. With them go only the pages the reader added, quotes and words they tick (all off at first, 20 pages at most), and, when switched on, what earlier readers said later ones may see. Where it came from is never sent. The two phones also tell each other how many files and bytes go across, and how far they are.
- The borrower sends back their progress, unless they switch off **Show the page I'm on** (on at first), and only the extras and pages they tick on Give back. Later readers see those only if the borrower allows it, and their name only with a second switch. Both start off.
- What was lent goes from the borrower's phone when the book is back.

### Open Library

The first internet service asked; the only others are the three in "The other libraries" below. All are reached only through `src/data/bookLookup.ts`, only when the phone is online, and only as the Internet setting allows: Ask each time, Always allow or Never. Never sends nothing.

It may receive:

- A book's Open Library work ID, asked for first. A book keeps it from the picks, its first details lookup, or Edit book.
- A book's ISBN. For a cover, a book with an ISBN asks `covers.openlibrary.org` by that ISBN before any search.
- A title and author, for a title search, or when there is no ISBN or Open Library doesn't know it. A Hindi or Marathi title goes in Latin letters too.
- The same ISBN again, for the record of the reader's own edition (publisher, year, format, size, translator, series), with the book's details.
- The same ISBN, or the cover's id, for the large picture of the cover a 3D book wears, once, when that book's page opens and Internet isn't Never. A front the reader photographed is left alone.
- The same ISBN again, for the book's language, when its title looks like a library's spelling of an Indian one.
- A cover id, to download that cover.
- A work id, for the book's details and editions list, in the same allowed lookup: an ISBN lookup, a title-search pick, a book added from Search, Fetch details again, or the first time an older book's view opens.
- The words or ISBN typed in Search (F25), and a result's work id, for its description. Never the phone's language.

When it is called:

- Missing covers, for library and circle books, run on their own under Always allow and Ask each time, with no question: at launch, when Shelf opens, when the phone comes back online, when the app comes to the front, and again while the app is open after Open Library couldn't be reached. A book view lookup fills a missing cover the same way. Imports use the same calls.
- Search (F25): only when the reader taps Search, never while typing. Ask each time asks once a search, which covers its further pages (five books each, the next as the list nears its end; it stops at 20 books until the reader taps Show more, which brings up to 20 more, at most 100), their covers, and the description of each book previewed. Covers go by cover id; by ISBN only for a typed ISBN with no cover id. Results are dropped when Search closes.
- Paste a list: each title is looked up when the reader goes to the next line (a pasted list, each line at once), by its ISBN, or its title and the author if given, and the shown matches' covers are downloaded. Ask each time asks once for the whole list, before the first. Nothing is sent while a line is being typed.
- In setup, no cover is looked up before the Internet page is answered. A pasted list or a scanned barcode there asks for itself, as elsewhere.
- After an import or a restore, covers start by themselves, Shelf's first; titles and page counts ask first under Ask each time, then go on at the next launch without asking again.
- Opening a cover downloads one cover, of the book's next locked edition, only when the reader taps the plus beside the book and none is on the phone already. An edition Open Library has no cover for is passed over for the next. Nothing downloads on its own.
- A cover a circle member shared by its id is downloaded by that id.
- A book a member suggests to a circle has its cover looked up as a circle's book does, by the same calls, only when the suggester's phone has no cover for it to share.
- A lent cover that didn't arrive over the mesh is downloaded by its id only under Always allow.
- Stoddle picks' covers are never bundled (Open Library's licence). After Add Stoddle picks (Shelf, Settings or setup's last step), each is downloaded once and kept, and a pick isn't shown before that. With Never, none are added. Under Always allow, a missing one is tried again when Shelf opens.

The other libraries (2026-12-30): Inventaire (`inventaire.io`), the German National Library (`services.dnb.de`) and the National Library of France (`catalogue.bnf.fr`), through `src/data/otherLibraries.ts`, which only `bookLookup.ts` uses.

- Asked only once Open Library has answered that it doesn't know a book or has no cover, never because it is slow, busy or down, or when the reader taps Look in other libraries.
- They may receive an ISBN, or a title and author, or the words or ISBN typed in Search. Inventaire also gets its own ids for the books and covers it found. Nothing else, and never the phone's language.
- Under the same Internet setting, and never before the reader was told of them (`stores/otherLibraries.ts`): in setup, in a question they said yes to, or by the note shown once under Always allow.
- In the background only Inventaire is asked.

Covers:

- A slow or failed download is tried again, never treated as no cover. Every edition's cover is tried.
- A book never goes back to its binding. A lookup never replaces a cover the book already has.
- Removing a cover puts on the next one the phone holds, else one looked up by the same calls.
- Covers and details stay on the phone.

### Handed to another app

The app itself sends nothing. Each of these happens only when the reader taps it.

- Words: Look up uses the phone's own dictionary. **Search the web** hands a search for the word to Safari (iOS) or the browser (Android).
- Settings → About → Source code hands `SOURCE_URL` (`src/config.ts`) to the browser.
- Report blocks the person and, when `REPORT_EMAIL` is set, opens a draft in the reader's mail app. The draft names the person only as this phone calls them, never by their address, and goes only if the reader sends it.
- Settings → General → Send feedback opens Stoddle's Google Play page (Android), an email draft to `FEEDBACK_EMAIL`, or the repository's issues page. The draft holds the app version, phone model and system version.
- After a crash, the next launch asks once about a report kept on the phone. The reader sees all of it first, and **Email the report** opens it as a draft. It holds the cleaned error, places in the app's bundle, the time, and the app, phone and system versions: no addresses, file paths or quoted words (`src/domain/feedback.ts`). Either answer deletes it. Exports never hold it.
- Export your data saves a file of the reader's own reading where they pick in the system's Save dialog. It holds no circle data and no addresses; loans are kept without addresses.

### Notifications

Local only: no push service and no internet call. On Android, cover downloads and an import's book details show a local progress notification that keeps them running off screen and comes down when they end.
