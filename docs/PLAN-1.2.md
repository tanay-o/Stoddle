# Stoddle 1.2 plan

## Context

1.1.0 (build 38) is with testers. 1.2 starts with how the app moves: a way back on every page, swipes for going back and for changing tabs, more depth on Shelf, and a sound to read to. Since 2026-12-23 it also has reading goals, books that hold pages you make, and scanned text you can edit freely. It carries the three items moved out of 1.1. The user adds to this release as it goes: new items land in the **Inbox** at the end, and become steps once agreed.

**Decided by the user (2026-12-22)**
- On any page you opened (a book, a chat, Settings), a swipe in from the left edge goes back.
- On a tab's first page (Shelf, Circles, Messages, Events, Me), a swipe in from the right edge goes to the next tab and from the left edge to the one before, in the dial's order.
- Every opened page shows the same Back arrow at the top left, as well as the swipe and Android's back.
- Two separate shadow changes: a shadow under Reading now's curved line, and a little more shadow behind every book.
- A background sound while logging. It is off until tapped: a sound button on Log reading, whose first sound is a ticking timer, with a few others to choose from. It plays only while the timer runs.
- Members suggest a book, Imports Part 2 and Doodled pages kept with a book move into 1.2 (steps 5 to 7).

**Decided by the user (2026-12-23)**
- **Goals:** books this year, minutes a day, pages this year, days a week.
- **Pop-up:** a setup step for new readers; for current readers with no goal, on the first open of 1.2. After Not Now, once more a week later, then each January.
- **A page:** always has a page number. It starts from blank paper or a photo of the real page the reader chooses to keep. It can hold a quote and highlights, and the reader can doodle on it.
- **3D:** only books with pages. The book view shows them slightly tilted with the page edges visible, and they open from the cover. A book without pages stays as it is today.
- **Lending:** the reader picks which pages, quotes and highlights go with the book. The borrower can send pages back, and they can be passed on in later loans.
- **Scanned text:** flows as plain text and is edited freely, as in Apple's apps.
- Books with pages (step 7) takes the place of Doodled pages.

**Decided by the user (2026-12-24), from the SDK review**
- Only features in the mesh SDK's official release (0.35.1) are planned. What is still unreleased waits in `docs/IDEAS.md`.
- The 32 KiB limit on a circle's documents is handled before new features (step 12).
- **Live reading now** (step 13): off until turned on, and members in range see any book by name.
- No new shared documents for now. A buddy read and shared circle notes are in `docs/IDEAS.md`.

**Not in 1.2 yet:** anything else in `docs/IDEAS.md`, until the user adds it here.

## How the work runs

Each step is built on its own, by whoever picks it up (an agent or a person), from this file.

**Every step**
1. Read `CLAUDE.md`, `docs/PLAN-1.2.md` (the decisions and your step), the README of each `src/` folder you touch, and the files named in your step. Use Node 24.
2. Work on your own branch, named below, in this folder. Use a separate worktree only if someone else is working in the folder. The git stash is shared, so don't use it.
3. Write the failing test first. Build only your step; put other ideas in `docs/IDEAS.md`.
4. Update `docs/DESIGN.md`, `docs/DEVIATIONS.md`, `CHANGELOG.md` [Unreleased] and the folder READMEs, and add your feature's states to the demo (`makeDemo`, under the `demo_made` record).
5. Run `npm run typecheck`, `npm run lint` and `npm test`. Push the branch. Open a PR only when the user says so, with numbered phone checks for them. Don't merge: PRs are merged together at the end.

**Never:** bump a version or build number, add a co-author trailer or a "generated with" line to commits or PRs, name the user's phone models, add an internet call, or say a gesture, sound or mesh feature works without a run on a phone.

**Stop and ask the user** when a step says so, when a spike fails, or when a decision above doesn't fit what you find. A redesigned screen is shown as a design artifact first, and built only after the user's clear yes.

| Step | Branch | Needs first | Main shared files |
| --- | --- | --- | --- |
| 0 Mock-up | design artifact, no branch | nothing | none |
| 1 Back on every page | `feat/back-everywhere` | nothing | `bookViewOptions.ts`, `BookScreen.tsx`, `CoverPullScreen.tsx`, `ui/BackButton.tsx` |
| 2 Edge swipes | `feat/edge-swipes` | 0, 1 | `MainTabs.tsx`, `BookShelf.tsx`, `ui/navigation.ts` |
| 3 Shelf shadows | `feat/shelf-shadows` | 0 | `theme.ts`, `ShelfBend.tsx`, `ui/BookCover.tsx` |
| 4 Reading sounds | `feat/reading-sounds` | 0 | `LogPage.tsx`, `LogDisc.tsx`, `modules/reading-sound` |
| 5 Suggest a book | `feat/suggest-book` | 12 | `stores/circle.ts`, `AddCircleBookScreen.tsx`, `notices.ts` |
| 6 Imports Part 2 | `feat/imports-1.2` | the user's export files | `importSources.ts`, `importAny.ts` |
| 7a Add a page | `feat/book-pages` | 0b, 9 | `BookScreen.tsx`, `modules/page-text`, a migration |
| 7b The 3D book | `feat/book-3d` | 0b, 7a | `TiltCover.tsx`, `CoverDisplay.tsx` |
| 7c Lending pages | `feat/lend-pages` | 0b, 7a | `domain/loans.ts`, `stores/loans.ts`, `LendScreen.tsx`, `GiveBackSheet.tsx` |
| 8 Goals | `feat/goals` | 0b | `stores/library.ts`, `StatGrids.tsx`, `OnboardingNavigator.tsx`, `MainTabs.tsx` |
| 9 Scanned text as plain text | `feat/scan-plain-text` | 0b, 1 | `ScanPage.tsx`, `PageText.tsx`, `domain/pageText.ts` |
| 10 Demo and release | `chore/demo-1.2` | all | `demo.ts`, `CLAUDE.md` |
| 11 Search for a book | `feat/shelf-shadows` (user's choice) | its own mock-up | `LogScreen.tsx`, `AddBookScreen.tsx`, `bookLookup.ts` |
| 12 Circle document sizes | `fix/circle-doc-size` | nothing; before 5 | `MeshService.ts`, `stores/circle.ts`, `stores/debug.ts` |
| 13 Live reading now | `feat/live-reading` | its own mock-up | `MeshService.ts`, `PrivacyScreen.tsx`, `App.tsx`, `CLAUDE.md` |

- Steps 1, 3, 4 and 12 can run side by side. Step 5 waits for step 12. Steps 7 to 9 are built in the order 9, 8, 7a, 7b, 7c. A step that needs an unmerged one branches from that branch and says so in its PR.
- Only the user can do these: phone checks, the mock-up's yes, and the real export files for step 6.

## Steps

### 0. Mock-up first
One private design artifact, in light and dark, for steps 2 to 4:
1. Changing tabs with a swipe: where the edge starts, how far the page follows the thumb, and the bounce at the first and last tab.
2. Shelf before and after: the shadow under the curved line (3a) and the shadow behind the books (3b), shown apart so each can be judged on its own.
3. Log reading with the sound button, off and playing, and the list of sounds.

Step 1 keeps today's Back arrow, so it needs no mock-up.

**0b. A second mock-up, for steps 7 to 9**, also private, in light and dark, and built only after the user's clear yes:
1. The goals sheet, the setup step, and Log's goal tile with one goal and with all four.
2. A scanned page as plain text: reading, selecting a passage, selecting a word, and typing with the keyboard up.
3. Adding a page, on paper and on a photo: page number, quote, highlights and doodles.
4. The book view with a book that has no pages, a few and many; the book opening from its cover, and a page turning.
5. Lending with Send with the book, the borrower's view, and Give back with pages of their own.

It settles two things with the user: how many pages a book can hold, and whether the borrower keeps the lender's pages after giving the book back.

### 1. Back on every page (F19)
Pushed stack pages already have the Back arrow (`HEADER_BUTTONS` in `src/ui/navigation.ts`), the back swipe (`PUSH_OPTIONS`) and Android's back. The gaps are the pages that open as a contained modal so the dial stays drawn over them (`bookViewOptions.ts` says why; keep that):

| Page | Arrow | Swipe back on iPhone | Android back |
| --- | --- | --- | --- |
| Pages pushed in the five tabs' stacks | stack header | yes | yes |
| Book view (`BookScreen.tsx`), Edit book, Bloom and its lists over a book | `BackBar` or `BackButton` | no | yes |
| Cover pull (`CoverPullScreen.tsx`) | `BackBar`, not during or after the reveal | no (`gestureEnabled: false`) | yes |
| Log reading (`LogPage.tsx`) | `BackButton`, keeps the session; Discard at the right | no | yes (`BackHandler`) |
| Scan a page (`ScanPage.tsx`) | `BackButton` | no | yes (`BackHandler`) |
| Full-size cover (`CoverDisplay.tsx`) | none, by the user's decision (2026-12-23) | no | yes (`BackHandler`) |
| Lend a book, opened from the book view | stack header | a sheet: swipe down | yes |
| Setup, after Welcome and before Done | `BackBar` | yes | yes |

Built on `feat/back-everywhere` (2026-12-23); the phone checks are pending.

- **First, finish the table:** go through every navigator (`src/features/*/*Navigator.tsx`) and every overlay mounted in `MainTabs.tsx`, and add any other page missing one of the three. Put the finished table in the PR.
- **One arrow:** every opened page uses `BackButton` (`src/ui/BackButton.tsx`, which draws `HeaderBack`) in the top-left place the stack header uses. The book view's "‹ Shelf" and the cover pull's "Close" become it. The cover pull keeps its own rules while the card is opening (no way out mid-reveal, as today).
- **Screen readers:** each modal page and overlay answers the escape gesture (`onAccessibilityEscape`) the same way as Back.
- The swipe on these pages comes in step 2.
- **Tests:** each page in the table renders the arrow, and it goes back.

### 2. Edge swipes (F19)
- **Rules** in `src/domain/edgeSwipe.ts`, pure and tested: how wide the edge zone is, how far or fast a swipe must go to count, and which tab comes next from the dial's order (`gems` in `MainTabs.tsx`, from `useDialGems`, so it follows the reader's own order and gems earned). No wrap: at the first or last tab, a small bounce and haptic.
- **Going back:** pushed stack pages keep native-stack's swipe. The pages and overlays in step 1's table get a left-edge swipe that does what their Back does.
- **Changing tabs:** on each tab's first page only. Drawn once, in the tab bar slot beside `NavDial` (`renderDial` in `MainTabs.tsx`), so every tab gets it the same way. It changes tabs exactly as the dial's `go` (`NavDial.tsx`) does, `tabPress` first, so listeners, the icon's play and an open Log reading page's question still work. Share that code rather than copy it.
- **One gesture** in `src/ui/` (gesture handler 3.5, the way `BookShelf.tsx` uses `usePanGesture`). It must win at the edge over Shelf's cover pan, Me's month swipe, the dial and any horizontal scroll, and let them all work as today away from the edge.
- **Motion** from the mock-up: the page follows the thumb a little, then the tab changes (today a fade, `TAB_FADE`). With Reduce Motion it doesn't follow.
- **Stop and ask if:** Android's own back gesture takes both screen edges when gesture navigation is on. Spike this on the Android phone before building: does a swipe in from the right edge on a tab's first page reach the app, and does one from the left? Take the findings and the options to the user.
- **Tests:** the rules in `edgeSwipe.ts` (zones, too short, fast flick, next and previous tab, no wrap, a tab hidden from the dial); a swipe over real navigators (`NavDialTabs.test.tsx`'s way) lands on the right tab.

### 3. Shelf shadows (F20)
Built on `feat/shelf-shadows` (2026-12-23) after the user's yes to its own mock-up, which was item 2 of step 0: medium for both, in light and dark. Added by the user: the painting behind Reading now has no fades, and is cut along the curved line. The phone checks are pending.

Two separate changes, each in its own commit, so either can be kept without the other.
- **3a. Under the curved line:** a soft shadow below Reading now's bend (`ShelfBend.tsx`), following its curve, as if the shelf had depth. Drawn in the same SVG (a gradient under the path), with its values in `theme.ts` beside `shelfBend`.
- **3b. Behind every book:** a little more shadow than today. A new `bookShadow` token in `theme.ts`, used by `src/ui/BookCover.tsx`. `coverShadow` stays as it is for date tiles, the mist capsule, the walkthrough and Scan a page. Use `boxShadow` so iPhone and Android look the same, and check it shows in dark mode (today's shadow colour is `light.ink`). Check the Reading now covers in `BookShelf.tsx`, which may draw their own.
- Check scrolling Shelf with many books stays smooth on the Android phone.
- Update `docs/DESIGN.md` and the design system artifact's screens.

### 4. Reading sounds (F21)
- **The button:** on Log reading (`LogPage.tsx`), placed as the mock-up shows; the disc's rim (`LogDisc.tsx`, `DiscRing.tsx`) is already full. A tap opens the list: Off, Ticking timer, and a few others (rain, fire, café, from the mock-up). Off until the reader picks one; the pick is kept in `kv` for next time.
- **When it plays:** only while the timer runs. It pauses with the timer, and stops on Done, on leaving the page (which pauses the timer) and when another book's timer starts. The rule goes in `src/domain/` with tests.
- **The files:** bundled, never downloaded. Each is CC0 or made by us, credited in `docs/CREDITS.md` with its source and licence checked. Short loops that join without a click, to keep the app small. Measure the size added.
- **Playing:** a small native module, `modules/reading-sound`, beside `modules/dictionary`. iPhone: `AVAudioPlayer` with the ambient audio session, so it follows the silent switch and plays along with the reader's own music. Android: a looping `MediaPlayer` that asks for audio focus politely. No third-party audio library.
- **To settle from the mock-up:** does it keep playing when the phone locks? The timer does. Sound while locked needs iOS's background audio mode, which App Review looks at.
- **Tests:** when it plays, pauses and stops; the pick is kept. **Demo:** a book with the ticking timer chosen.

### 5. Members suggest a book (from 1.1)
As 1.1's step 1b in `docs/PLAN-1.1.md`, unchanged: F18 in the spec, a mesh feature, a two-phone check. Read the SDK types, the Offline Protocol skill and the spec's "SDK gotchas" first.

### 6. Imports Part 2 (from 1.1)
Readwise, LibraryThing, Libby and Kindle clippings, and highlights as quotes, as in 1.1's step 5. **Waits for real export files from the user.** A source without a real file doesn't get its own row.

### 7. Books with pages (F24)
Replaces 1.1's Doodled pages. No library card, no list of past readers and no signing (user's decision, 2026-12-20).

**7a. Add a page**
- **Add Page** in the book view: page number (required), then Paper or Photo. Then add a quote (typed, scanned or one already kept), mark highlights, and doodle: pen, highlighter, a few theme colours, eraser, undo.
- New `src/domain/bookPages.ts` (rules, tested), `src/data/bookPages.ts`, `src/stores/bookPages.ts`, and a `book_pages` table in the next free migration. Pages are sorted by number.
- Doodles are saved as strokes, not a picture, and drawn with Skia, which the app already has. Highlights are ranges in the quote, or highlighter strokes on a photo.
- A photo page needs a book you own or are borrowing (`canScanPages`). `modules/page-text` gains a way to save a cropped, smaller JPEG without location data. **Scan a page still deletes its photo**; only Add Page → Photo keeps one.
- Deleting a page offers Undo. Merging doubled books moves its pages. Export and restore include them; Reset clears them.

**7b. The 3D book**
- In the book view, a book with pages rests at a slight tilt with its page edges showing, thicker with more pages. Build on `TiltCover.tsx`, `useCoverLean.ts` and `CoverDisplay.tsx`. Shelf stays flat.
- Tapping the cover grows it, opens it, and a swipe turns the pages. Back closes it the same way.
- Spike the page turn on the Android phone first. Reduce Motion fades instead. Screen readers get Next page and Previous page, the page number and the quote.

**7c. Lending pages**
- `LendScreen.tsx` gains **Send with the book**: pages (highlights go with them), quotes, notes and words, all off at first.
- `GiveBackSheet.tsx` gains the borrower's pages, off at first, and says **"<name> can pass these on when they lend the book again."**
- New loan signals in `src/domain/loans.ts` list what is sent; each page then goes as its own file through the existing `sendFile`. The borrower asks again for any page that didn't arrive when the two phones next meet. 1.1 ignores the new signals, so lending to it works as today.
- A page sent back shows "From <name>". The owner can remove any page.
- Read the SDK types, the Offline Protocol skill and "SDK gotchas" first. Needs a two-phone check, plus one with a phone still on 1.1.

**Privacy rule change, in the same PR as the code:** `CLAUDE.md`, `PRIVACY.md`, the spec and `docs/DEVIATIONS.md` will say that a page photo you add to a book is kept on the phone, and goes only to a friend you lend that book to, only when you tick it, over the nearby mesh.

Proposed, not the user's words: a page passed on to another friend says "From an earlier reader", without the name.

### 8. Goals (F22)
- **One sheet** with four rows, each optional: books this year, pages this year, minutes a day, days a week. Save needs at least one; Not Now closes it. Settings → Reading and Log open the same sheet, which replaces `GoalPrompt.tsx`.
- **Setup:** a skippable `GoalsScreen.tsx` after Interests. Skipping counts as Not Now.
- **When it is due:** pure rules in `src/domain/goals.ts` with `now` and `timeZone`. It waits for the launch animation, walkthroughs, Log reading and the keyboard, as `CrashAsk.tsx` does, and never shows together with that one.
- **Progress:** Log's goal tile (`StatGrids.tsx`) shows each goal that is set. Books keep today's count; the rest come from logged sessions.
- **Storage:** today's `reading.goal` stays, so nobody loses a goal. The other three and when we last asked go in `kv`. Goals are exported and restored, and stay on the phone.

**Proposed, for the user to correct in the mock-up:**
- Someone who already has a book goal isn't shown the pop-up on updating; they next see it in January, filled in with last year's numbers.
- The January pop-up waits at least a week after the last time we asked.
- Reaching the pages goal gets confetti like the books goal. Daily and weekly goals just fill up. No goal notifications.

### 9. Scanned text as plain text (F23)
- `paragraphsOf` in `src/domain/pageText.ts` turns the printed lines into paragraphs. It uses indents, gaps and short last lines, and mends split words with the existing `joinLines`. The page-number line is left out.
- `PageText.tsx` becomes **one text field** for the whole page: tap to place the cursor, select with the phone's own handles and menu, type, paste and undo. The line rows, Edit button and Quote/Words switch go.
- Select a passage for **Keep Quote**; select one word for **Save Word** and **Look Up**. These buttons sit above the keyboard while it is up. Autocorrect stays off so the book's words aren't changed.
- The page number dial, left/right page choice and last-page scan stay as they are. The editor for a kept quote uses the same field.
- Try selection and the keyboard on both phones early: Android can drop a selection when the field loses focus.

### 10. Demo and release
- Check the steps together and fill the demo's gaps.
- 1.2.0 (features take a minor version), only when the user says so, through `scripts/bump-version.sh`.

### 11. Search for a book (F25)
Added by the user on 2026-12-23, with its own mock-up. Built on step 3's branch at the user's request, before step 10.
- A magnifier among Shelf's gems, and Add a book's Find online, open `SearchScreen.tsx`.
- Your shelf shows as you type and sends nothing. Open Library is asked only on Search, five books a page with their covers, and the next five near the end of the list, up to 100 (`stores/bookSearch.ts`, rules in `domain/bookSearch.ts`).
- A result opens `BookPreviewScreen.tsx`: cover, description, the shelf to put it on (Want to read first) and Add to my library.
- The phone's language is not sent, so some covers are of foreign editions (user's decision).

### 12. Circle documents that always reach a new member
**Not built yet; build it before step 5**, which adds to the same member document. No mock-up: nothing on screen changes except the Debug screen.

**The problem.** In a circle, SDK 0.35.1 sends a whole document only up to 32 KiB. Over that it reports `data_doc_unsyncable` with `group_space_has_no_media_path`. Phones already in step get small changes and are fine; someone who joins needs the whole document and never gets it. Read in the SDK's source (`crates/offline-protocol/src/protocol/data_sync.rs`, v0.35.1); not measured, and not seen on a phone.

Documents that can grow:
- `p.<address>`: up to 9 weeks of sessions per book, week and day totals, and shared quotes and thoughts of up to 2,000 characters each, with no limit on how many.
- `rsvp`: a key per member per meetup, each holding a full address, and more for check-in. It may be the first to reach the limit in a big circle.
- `room` and `events`: expected to stay small, but measured too.

**12a. Measure**
- Add `docSize(circle, doc)` to `MeshService.ts` and both services, over the SDK's `DataStore.docSize` (the compacted size).
- The Debug screen (`stores/debug.ts`) lists each document of the open circle with its size, largest first, and marks any over 24 KiB.
- Measure typical and heavy cases: a daily reader with 3 books and 30 shared quotes; circles of 8 and 50 with a year of weekly meetups.
- **Stop and show the user the numbers.** They decide which parts of 12b are built.

**12b. Split what needs it**
- **Shared quotes and thoughts:** once `p.<address>` nears 24 KiB, new ones go to `s.<address>.<n>`, each kept under 24 KiB. The oldest move out of a member document that is already too big: written and flushed in the new place first, then removed from the old one. Items keep their key, so a copy in both places counts once.
- **Reading them:** the load in `stores/circle.ts` gathers from `p.` and `s.` documents. `contributionsFromDoc` and `putShared` stay as they are.
- **RSVPs:** if the numbers call for it, bring the user a design first. Every member writes to that document, so phones on build 38 must keep working.
- Which document an item goes to is a pure rule in `src/domain/`, tested.
- **Older phones:** build 38 ignores `s.` documents, so it misses only the items stored there until it updates. Small circles never reach that point.
- **The fake** (`FakeMeshService.ts`) gets the 32 KiB rule, so tests fail where a real circle would.
- **Tests:** a late joiner gets everything from a heavy member; nothing is lost if the app closes midway through a move; an old and a new phone in one circle.
- **Phone check:** in a heavy member's circle, a third phone joins and sees their page, quotes and place in the ranking.

### 13. Live reading now (F26)
Needs its own mock-up and the user's clear yes before any code. F26 joins the spec when it is built.

**What it does.** While your reading timer runs, members of your circles who are in range see "Reading now" with the book's title.

- **Switch:** Settings → Privacy, beside Visible nearby (`PrivacyScreen.tsx`), off at first. Its footer says exactly what is sent: the title of any book you time, even one that isn't in the circle. Reset settings turns it off.
- **Who gets it:** only members of your circles, in range now, not blocked, and on a version that understands it. A person in two circles gets it once.
- **How it travels:** a direct message with the SDK's `ephemeral` option: sent once over a live link, never queued or retried. Not a group message, because the SDK sends some of those as ordinary queued ones when a member keeps missing them.
- **Older phones:** build 38 would show the message as chat. So each phone marks in its own member document that it understands live reading, and nothing is sent to a phone without that mark.
- **Timing:** when the timer starts, about once a minute while it runs, and when a member comes into range. One "stopped" message on pause, Done or leaving the page. The other phone also clears it after 2.5 minutes of silence.
- **Not kept:** held in memory only. No history, no notification, no Bloom.
- **Code:** `src/domain/liveReading.ts` (encode, decode, when to send, when it goes stale), modelled on `domain/hello.ts` with `now` as a parameter. `src/stores/liveReading.ts` sends from the timer's state and `useNearby`, and takes incoming ones before chat is saved, as `takeHello` does in `App.tsx`. `sendLive(peer, body)` in `MeshService.ts` and both services; a send with no link or no session yet is skipped quietly.
- **The mock-up settles:** where it shows (the circle's page, Members, or both), the wording, and how it looks with several people reading.
- **Tests:** off sends nothing; an old phone gets nothing; stale and blocked ones are ignored; pausing clears it; nothing lands in chat.
- **Phone check:** start, pause, lock the phone, walk out of range, and one phone still on build 38. An iPhone may stop the updates while locked, so check whether the line clears too early.
- **Demo:** one circle member reading now.

**Privacy rule change, in the same PR as the code:** `CLAUDE.md`, `PRIVACY.md`, the spec and `docs/DEVIATIONS.md` will say that, with this switched on, the title of the book you are timing goes to your circles' members in range.

## Inbox
The user's next 1.2 items go here first, with the date. Each becomes a step once its decisions are agreed.

- (empty)

## Verification

- `npm run typecheck`, `npm run lint` and `npm test` on every PR. New tests: `edgeSwipe.ts`'s rules; every page in step 1's table has its arrow; when a sound plays; when the goals pop-up is due (first open, a week later, New Year, time zones) and each goal's progress; paragraphs from the scan samples in English and Devanagari; page rules; old and new loan signals; the pages migration; export and restore.
- **By hand on both phones** (numbered steps in each PR): back by arrow, swipe and Android back on every page in the table; changing tabs by swipe in both directions, at both ends, with the dial in a custom order; the edge doesn't break Shelf's cover swipe or Me's months; Android with gesture navigation and with the three buttons.
- **Sounds:** with the silent switch on and off, with music playing in another app, with headphones, locking the phone, and a call coming in.
- **Pages, goals and scanned text:** editing and selecting a scanned page; the pop-up on a new install and on an update; adding, drawing on and turning pages; lending pages and giving them back, including walking apart midway, and with one phone still on 1.1.
- Check every changed screen in light and dark, at the largest text size, with Reduce Motion, VoiceOver and TalkBack.

## Risks

- A circle's documents may already be near the 32 KiB limit on testers' phones: step 12 measures first.
- Android's gesture navigation owns both screen edges: the tab swipe may need another start point there (step 2's spike).
- Edge swipes can clash with Shelf's cover pan, the dial and horizontal scrolls.
- Audio sessions behave differently with other apps' music and calls on each platform.
- Sound files make the app larger.
- Steps 7 to 9 make 1.2 much larger, and step 7 is the biggest part. 7a, 7b and 7c are separate branches, so lending pages can move to a later release if needed.
- Photos are far larger than covers and will be slow over Bluetooth, so progress is shown per page.
- The page turn may be slow on Android, hence the spike.
