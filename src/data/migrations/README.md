# src/data/migrations

One file per schema version: `NNN_name.ts` exports `migrationNNN: string[]`, run in order by
`migrate()` in `../schema.ts`, which then sets `PRAGMA user_version`.

- **Append only.** A migration that shipped in any build never changes; fix forward with a new one.
- Add the import and the array entry in `schema.ts`, and any new table to `wipeDb()` there.
- Start the file with a comment saying what it adds and why (version and date).
- `__tests__/data/schema.test.ts` checks the chain; data tests use `migratedMemoryDb()`.

| Version | Adds |
|---|---|
| 001–012 | messages, rooms, library, covers, piles, reads, chat reads, details, people, unlocks, edition facts, Bloom |
| 013 | `lists`, `list_books` (0.10.0) |
| 014 | `messages.peer`, `direct_reads`, `blocked_peers` (0.10.0) |
| 015 | `profiles`, `profile_versions`, `friends`, `rooms.profile_id` (0.10.0) |
| 016 | `books.owned` (0.11.0) |
| 017 | `circle_shared`: what members shared with a circle, kept after they leave (0.11.0) |
| 018 | `people.nearby_*`: the name, emoji and colour a phone said hello with under Visible nearby (0.12.0) |
| 019 | `notice_seen`: notices already seen, for the bell and People (0.12.0) |
| 020 | `book_words`: new words kept from a book, with page and meaning (0.13.0) |
| 021 | `loans`: books lent to and borrowed from friends, each side's state, progress and give-back extras (lending) |
| 022 | `books.pick`, `pick_covers`: untouched Stoddle picks, and their covers by Open Library cover id, kept so they are never downloaded twice (Stoddle picks) |
| 023 | `covers_removed`: books whose cover the reader took off on purpose, never fetched back (covers everywhere, 2026-12-05) |
| 024 | `circle_covers.hash`: a circle cover's attachment hash, to hold it for members and hand it over (circle covers over the mesh, 2026-12-05) |
| 025 | `circle_requests`: invites and join requests, kept until answered (2026-12-05) |
| 026 | `circle_mirror`: the last copy of each circle's mesh reads, shown while the mesh is off (2026-12-15) |
| 028 | Clears `covers_removed`: a book never goes back to its binding, and the table is no longer written (2026-12-16) |
| 029 | `edition_images`: locked edition covers downloaded ahead of an unlock, by cover id, or marked missing (2026-12-16) |
| 030 | `books.page_set`, `books.page_set_at`: the page the reader says they are on, and since when (1.1) |
| 031 | `book_quotes`: quotes kept from a book on their own, such as from a scanned page (1.1) |
| 032 | No profile photos: a profile that showed one goes back to its emoji or initials, and every photo is deleted (1.1) |
| 033 | `book_copies`: your copy of a book you own, its sides, where it came from and its condition (1.2) |
| 034 | `book_pages`: the pages a reader adds to their own copy, as text or a photo, with highlights and what is stuck on (1.2) |
| 035 | `book_picks`: the quotes and words picked as pages of a copy (1.2) |
| 036 | `book_pages.drawing`: what is drawn on a page, as strokes (1.2) |
| 037 | `loan_files`: what goes with a lent book, each way, until the other phone has it; `loans.pass` and `loans.peer_files`; who left a page (1.2) |
| 038 | `books.borrowed`, `books.lent_cover`: a friend's copy is a book of its own, in its owner's cover (1.2) |
| 039 | `loans.page_hidden`: the borrower keeps the page they're on to themselves (1.2) |
| 040 | `loans.pages_back`: how many pages come back with the book (1.2) |
| 041 | `book_pages.draft`, `book_quotes.draft`: a page or a quote still being written (1.2) |
| 042 | `books.joined`: the ISBN, page count and date of each copy joined into a book (1.2) |
| 043 | `books.stoddle`: came as a Stoddle pick, on the picks' own shelf (`shelf`) or across the shelves (`spread`), and stays one (1.2) |
| 044 | `loan_files.size`: a file's bytes, kept once it has arrived; `loans.coming`: what the other phone said it is sending (1.2) |
| 045 | `book_details.series`, `.edition`: the series and the reader's own edition, as JSON; `sharp_fronts`: the large picture of the cover a 3D book wears (2026-12-30) |
| 046 | `circle_photos`: photos of an admin's copy of a circle's book; no `image` while one is asked for (2026-12-30) |
