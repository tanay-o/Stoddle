# src/data

SQLite on the phone, and the app's only internet calls. Each module takes a `Db` (see `schema.ts`)
as its first argument; stores pass `services().db`.

## Files

- `schema.ts`: the `Db` interface, `migrate()`, and `wipeDb()` (Reset this phone). **Add every new
  table to `wipeDb`.**
- `migrations/NNN_name.ts`: one array of SQL statements each. **Append only; never edit a migration
  that has shipped.** Register it in `schema.ts`'s `MIGRATIONS`, in order. Latest: `015_profiles`.
- `db.ts`: opens the database in the folder kept out of iCloud and computer backups.
- `kv.ts`: small settings as key/value.
- `library.ts`: books, sessions, reads, covers, details, links to circle books. `deleteBook` removes
  everything that belongs to a book (add new per-book tables there too).
  `mergeBooks` (1.1) moves every row of one copy to another: a new table with a library `book_id`
  must be added to it and to `deleteBook` (a test fails until it is).
- `bookPages.ts`, `bookPicks.ts`, `loanFiles.ts` (1.2): a copy's pages, the quotes and words picked as
  pages, and what goes with a loan.
- `bookCopies.ts` (1.2): your copy of an owned book (`book_copies`). `setOwned` and `putCover` call
  `noteCopyFront`, so the copy's cover is written down before another goes on. Read one at a time: rows
  hold pictures.
- `demoMark.ts`: the demo's record, so Bloom can leave the demo's books out.
- `lists.ts`: your own lists (`lists`, `list_books`).
- `messages.ts`: circle chat rows and SDK delivery statuses (`outbound_ids`).
- `direct.ts`: direct messages (rows of `messages` with `peer` set and an empty `room_id`),
  `direct_reads`, `blocked_peers`, and `inbox()` for the Messages tab.
- `profiles.ts`: up to five reader profiles (`profiles`, `profile_versions`, and `rooms.profile_id`).
- `friends.ts`: in-person friendships (`friends`) and their cached `ShareCard`s.
- `notices.ts` (0.12.0): which notices were seen (`notice_seen`). `people.ts` also keeps Visible
  nearby's hellos (`recordHello`, `clearHellos`).
- `circles.ts`, `invites.ts`, `circleCovers.ts`: circles on this phone, unread marks, covers.
- `circleMirror.ts` (2026-12-15): the last copy of each circle's mesh reads (`circle_mirror`), for
  `stores/mirroredMesh.ts`. Leaving a circle deletes it; it is never exported.
- `people.ts`: everyone this phone has met. Forgetting someone deletes their row (blocks live apart).
- `bloom.ts`, `unlocks.ts`: the Bloom ledger, edition lists and unlocked covers, and
  `edition_images` (2026-12-16): locked edition covers downloaded ahead, by cover id, which an
  unlock takes instead of downloading; `deleteBook` drops those no book lists. An unlock puts its
  cover on a book that shows its binding; `library.wearKeptCovers` dresses any bare book from a
  picture the phone already holds (2026-12-15), and `library.nextCover` is the one that goes on
  when the reader removes a cover (2026-12-16).
- `otherLibraries.ts` (2026-12-30): Inventaire and the German and French national libraries, asked by
  `bookLookup.ts` alone, after Open Library, and never before the reader was told. `lookupHttp.ts` is what both share.
- `bookLookup.ts`: **the only door to the internet**, to Open Library first, as
  the Internet setting allows (see `CLAUDE.md`). `searchPage` and `description` serve Search (1.2). `coverFor` finds a cover for a book that has
  none (2026-12-04): by its ISBN from the covers server first (`coverByIsbn`, 2026-12-15), which
  answers even while the API server is down, then by search, then every edition's cover. A cover
  image may take 30 s and is asked for again twice; one that fails throws, and only a cover Open
  Library has no image for is null (2026-12-16). Tests swap it with `setBookLookup()`. Open Library limits requests per IP
  address, not per app or account, and needs no key. A 429 or 503 is `busy`: every API request
  waits (its `Retry-After`, else 5, 15, then 45 s), tries again up to three times, and the pace
  slows from 400 ms to 1 s for the rest of the launch (2026-12-14). `watchLookupWait` says when
  lookups are waiting. Since 2026-12-16 the User-Agent names the repository and the report
  address (Open Library's contact rule), lookups nobody waits for (`{ background: true }`, and
  `findMany`, 20 ISBNs to a request) go 1 a second behind the reader's, and a `busy` error says
  which limit (`busy`, `limit` for a 429, `isbnLimit` for the covers server's limit on covers by
  ISBN, which then rests 5 minutes while the search goes on).
- `coverColours.ts`, `pickCsv.ts`: reading a cover's colours; picking files to import (any file,
  several at once, since 2026-12-15).
  `readImportFile.ts` turns a file's bytes into text (UTF-8, UTF-16 or, since 1.1,
  Windows-1252), Excel sheets (unzipped
  with `fflate`), or unreadable.
- `exportData.ts` (0.16.0): gathers everything an export holds, saves it through the system's Save
  dialog (via `native/exportFile.ts`, a cache file that is removed after), and writes a planned
  restore in one transaction.

## Testing

`test-support/memoryDb.ts` gives a real in-memory SQLite behind the same `Db` interface:
`migratedMemoryDb()` for a fresh database at the latest migration. Tests are in `__tests__/data/`.
Unread counts use arrival order (`rowid`), never sender time.

0.11.0: `circleShared.ts` (what members shared with a circle; `removeCircle` clears it) and
`library.setOwned`. `coverColours.ts` has `knownCoverColours` (cache only) and `coverColoursLater`
(off the opening frame): never decode a cover while a screen renders.
