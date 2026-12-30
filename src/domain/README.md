# src/domain

Pure TypeScript: the app's rules and numbers. No React, no SDK, no SQLite, no network, no clock.
`now` and `timeZone` are always parameters; random sources (`random: () => number`) too.

Every file here has a test in `__tests__/domain/<name>.test.ts`. Write the test first.

## Files by area

- **Library and reading:** `library.ts` (books, piles, sessions, reads, finishes, and `bookPage`, the page you are on), `stats.ts` and
  `circleStats.ts` (speed, streaks, pace), `meStats.ts` (Me's numbers), `readingStats.ts` (1.1: Rhythm, Depth, a book's story and when you may finish), `lists.ts` (your own lists),
  `mergeBooks.ts` (1.1: two copies of a book made one; what counts as two is in `circleBooks.ts`), `joined.ts` (1.2: the ISBNs and page counts of copies joined into a book),
  `lastRead.ts`, `sessionNotes.ts`, `minuteOptions.ts`, `importCsv.ts` (Goodreads and StoryGraph;
  `planImport` matches books already here and fills only what they lack, 2026-12-16),
  `importAny.ts` (2026-12-15: books from any file, and merging several; 1.1: a pasted list),
  `pastedList.ts` (1.1: each pasted book's match and shelf), `bookSearch.ts` (1.2: your books that match a
  search, results you already have, and when the results end), `textEncoding.ts` (1.1: UTF-8 or
  Windows-1252), `timeLeft.ts` and `coverStream.ts` (1.1: the Importing page's time and rows), `xlsxRows.ts` and
  `xmlTree.ts` (Excel sheets and a forgiving XML/HTML reader for it), `isbn.ts`,
  `bookBox.ts` (how large and in which shape a book's cover is drawn), `pictureShape.ts` (a picture's shape from its first bytes),
  `coverStatus.ts` (2026-12-15: which books are still a binding, and why),
  `exportData.ts` (0.16.0: the Goodreads, StoryGraph and Stoddle files, and planning a
  restore that only adds, but for which profile is main), `picks.ts` (the Stoddle picks: 14 to 27 chosen from the profile's genres out of `quotedPicks.ts`, whose lines `scripts/check-pick-quotes.py` checks; `picksCatalog.ts` only finds the covers of picks from before 1.2; `pickPage.ts` is the page inside one; a few on each shelf; untouched picks count in no stat, see `countedBooks` in `library.ts`).
- **Circles and sync:** `docs.ts` (doc names, the chat envelope `encodeChat`/`decodeChat`),
  `docSizes.ts` (the 32 KiB a new member can be sent of one document), `sharedDocs.ts` (which document a shared quote goes in), `bookSuggestions.ts` (F18: books members suggest),
  `docJson.ts`, `memberDoc.ts`, `circleBooks.ts`, `eventDocs.ts`, `events.ts`, `readingWindow.ts`,
  `ranking.ts`, `validate.ts`, `types.ts`, `presence.ts`, `people.ts`, `profile.ts`, `profiles.ts`,
  `shareCard.ts`, `friends.ts`, `syncHealth.ts` (what is wrong with nearby sync, its words for
  the sync line, the dialog, Settings and "nobody nearby"; the retry back-off).
- **Messages:** `thread.ts` (Messages-style runs, tails, time lines, inbox times).
- **People and notices (0.12.0):** `hello.ts` (Visible nearby's hello: format, freshness, every ten
  minutes), `notices.ts` (the bell's and People's one list: what is waiting, seen ids, meetup
  fingerprints). `docs.ts` also has `parseAnyCode` for Scan a code.
- **Notifications:** `notify.ts` (what to post as things arrive, and its words), `reminders.ts` (the
  meetup and reading reminders to schedule), `notificationPrefs.ts`.
- **Bloom and covers:** `bloom.ts` (every amount and limit),
  `bloomHistory.ts` (the ledger newest first and day by day), `unlocks.ts` (milestones,
  the book view's covers, and which one opens next), `peel.ts` (1.2: a cover rolling off a book under a finger), `bookLookup.ts` (parsing Open Library, and which searches to make for a book), `romanise.ts` (Hindi and Marathi in Latin letters, for those searches), `coverTitle.ts` (the title and author among the words on a front cover), `nativeScript.ts` (a library spelling back in the book's own script),
  `lookupErrorText.ts` (the words for a lookup that failed: offline, slow, server, no network),
  `detailsState.ts` (the details gem), `coverColours.ts`.
- **Look and motion:** `bindings.ts` (never reorder: hashes index it), `look.ts`, `motionValues.ts`,
  `coverFlight.ts`, `coverSwipe.ts`, `edgeSwipe.ts` (1.2: the rules for swipes from the screen's edge; the gesture is `ui/EdgeSwipe.tsx`), `shelf.ts`, `dial.ts`, `gems.ts`, `marquee.ts`, `monogram.ts`,
  `launchGate.ts`, `countUp.ts`, `celebrations.ts`, `goals.ts` (the reading goals' counts, and when the dial shows the year) and `goalQuestions.ts` (their words and numbers).
- **Time:** `week.ts` (local dates, ISO weeks, time-zone maths). Use it; never `new Date().getDay()`.
- **Feedback:** `feedback.ts` (1.1: the drafts, and what a crash report may hold; `cleanWords` takes out
  anything of the reader's), `report.ts` (reporting a person), `mailto.ts`.
- **Demo:** `demo.ts` has what it adds and the guide to it; `oldDemo.ts` has what demos before 1.2 added, only to take them off.

## Rules

- A function that needs today takes `now: number` and `timeZone: string`.
- Keep values the spec or `docs/DESIGN.md` pins (amounts, limits, timings) as named exports, and test
  them by value, so a change is a deliberate one.

0.11.0: `circleBackground.ts` (the bundled paintings by number), `contributions.ts` (what members
share with a circle), `favourites.ts`, `tilt.ts` (how a cover leans), `matchesBook` in
`bookLookup.ts` (title and author matching for the title-only search).

0.11.1: `paintingPlace.ts` (where a circle's painting sits in each view: `coverRect`, `dragFocus`, the `meta.background_place` value).

0.11.1: `shelfFan.ts` (the pose of each cover in a wheel stop's fan, shared by the wheel and the open shelf).

0.15.0: `readingTimer.ts` (the time the reading timer has counted), `typedValue.ts` (a typed whole number, checked against a range).
