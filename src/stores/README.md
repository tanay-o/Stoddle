# src/stores

App state, in zustand stores. A store is where `data/`, `mesh/` and `domain/` meet: it reads and
writes SQLite, sends over the mesh and applies the pure rules. Screens read stores with selectors
(`useX(state => state.field)`) and call their actions; tests drive them with `getState()`.

## Patterns

- `services.ts`: `configureServices({ mesh, db, notifier })` once in `App.tsx`; stores reach both through
  `services()`. Tests configure a `FakeMeshService` and `migratedMemoryDb()`.
- `mirroredMesh.ts` (2026-12-15): `App.tsx` wraps the mesh so circle reads that work are kept on the
  phone, and returned while the mesh isn't running (Bluetooth off or refused). Circles keep showing
  their books, members and meetups; only the dial's mist says sync is off.
- `attachX()`: registers mesh listeners and identity subscriptions. Called once in `App.tsx`,
  **before the mesh starts**, so no event is missed. Most reset on onboarding (Reset this phone).
- Writes go to SQLite first, then `refresh()`/`reload()` re-reads, so the store mirrors the phone.
- Pure decisions belong in `domain/`; a store only gathers inputs and stores results.

## Stores

- Library and reading: `library.ts`, `log.ts` (timer, sessions), `lists.ts`, `unlocks.ts`,
  `editionCovers.ts` (2026-12-16: a tap on a book's plus downloads its next locked
  edition's cover, one since 1.2; nothing downloads on its own),
  `bloom.ts`, `bloomFacts.ts`, `launch.ts`, `exportData.ts` (0.16.0: Export your data, and
  restoring a Stoddle export, which reloads every store after). `library.fetchMissingCovers` and
  `attachMissingCovers` fill in books with no cover (2026-12-04); `retryMissingCovers` serves
  Settings → Covers (2026-12-05). `sweepCovers` is the one entry point
  for launch, foreground, back online and Shelf, picks included, and tries again on its own
  while Open Library can't be reached (2026-12-15). Since 2026-12-16 there is one cover run, in
  Shelf's order (`coverOrder`); a book that found nothing waits a day (`coverPaused`). A book Open
  Library was slow for is marked and the run goes on, and `dressBindings` dresses bare books
  from covers the phone holds, such as a circle's (2026-12-16).
  `backgroundWork.ts` pauses long work off screen on iOS and shows Android's progress
  notification, which keeps it going; the import fill uses it too.
- `importing.ts` (1.1): watches the cover run for the Importing page and Shelf's line. The run itself
  does the books Shelf shows first, then the rest (`startImport` in `library.ts`).
  `pastedList.ts` (1.1): looks up titles as they are entered and adds them, each book on its own shelf.
- `goalsPage.ts` (1.2): whether the goals questions show, and the year they were last handled for, so the
  dial shows the year only until then. They never open by themselves. The goals themselves are in `library.ts`.
- `bookSearch.ts` (1.2): Search's results, covers and descriptions, five books a page, and
  after every 20 books it waits for Show more. One page loads at
  a time, and an answer to an older search is dropped. Nothing is saved.
- `doubles.ts` (1.1): books on the shelf twice, merged or kept, with the timer, the waiting log and
  circles following the copy that stays.
- Circles: `circles.ts` (the list, requests), `circle.ts` (the open circle), `circleLog.ts`,
  `suggestions.ts` (F18: suggesting a book, adding and declining it) and `suggestedBooks.ts` (reads them with the circle's books),
  `bookSizes.ts` (an admin gives the circle its books' printed sizes) and `printedSizes.ts` (the size of a book here, from its lender, a library or its circle),
  `sharedItems.ts` (what members share, spread over documents small enough for a new member),
  `chat.ts` (the open circle chat), `events.ts`, `stats.ts`, `admin.ts`.
- Messages and people: `direct.ts` (the inbox, the open direct conversation, block, delete),
  `friends.ts`, `people.ts`, `nearby.ts` (phones near now), `profileSheet.ts`, `hello.ts` (Visible
  nearby: sends and takes hellos, hides the phone when off), `syncAsk.ts` (said once about sync), `notices.ts` (0.12.0: `useNotices`,
  accept/decline from a notice, seen ids).
- `arrivals.ts` (1.2): counts a friend's book, page or message arriving while the app is open, for its haptic.
- Notifications: `notify.ts` (posts what arrives, keeps reminders and the badge), `notifyPermission.ts`
  (asking, in context), `notificationPrefs.ts`, `listening.ts` (the background switch, and
  Stop in Android's notification).
- Sync: `syncHealth.ts` (the sync check: reads Bluetooth access, the radio and the connection while
  the app is in front, retries a failed start, restarts a mesh that stopped; `fix()`, `restart()`,
  `useSyncProblem`). It never starts sync that is off, and does nothing in the background. Only
  `useIdentity.startSync()`, for a reader who asked, turns the radios on; `meshStatus` is the mesh
  itself, open from launch with them off.
- `crashReport.ts` (1.1): `catchCrashes`, set in `index.js` in release builds, keeps one report as the app
  goes down and lets it crash as usual; `useCrashReport` holds it for `features/CrashAsk.tsx`.
- Phone and app: `identity.ts` (name, picture, About, phase), `profiles.ts` (up to five profiles
  and circle mapping), `profileSync.ts`, `onboardingDraft.ts`, `appearance.ts`, `gems.ts`,
  `device.ts` (time zone, locale), `celebrate.ts`, `walkthroughs.ts` (spec F10: walkthroughs
  seen, milestones reached, Show tips, the one showing; per phone, cleared by Reset this phone), `demo.ts` (`addDemo`, `removeDemo`, and `useDemo` for the phase and progress; what it makes is recorded in `demo_made`, so removing takes nothing of the reader's), `debug.ts`.

Tests are in `__tests__/stores/`.
- `circlePhotos.ts` (2026-12-30): an admin's photos of their copy of a circle's book, shared when they say yes and fetched on a member's tap. `sharpFronts.ts`: the large picture of a 3D book's front. `otherLibraries.ts`: whether the libraries after Open Library may be asked.
