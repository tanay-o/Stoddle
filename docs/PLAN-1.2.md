# Stoddle 1.2 plan

## Context

1.1.0 (build 38) is with testers. `main` is 1.2.0 (build 39) since 2026-12-28, not uploaded yet. 1.2 starts with how the app moves: a way back on every page, swipes for going back and for changing tabs, more depth on Shelf, and a sound to read to. Since 2026-12-23 it also has reading goals, books that hold pages you make, and scanned text you can edit freely. It carries the three items moved out of 1.1. The user adds to this release as it goes: new items land in the **Inbox** at the end, and become steps once agreed.

**Decided by the user (2026-12-22)**
- On any page you opened (a book, a chat, Settings), a swipe in from the left edge goes back.
- On a tab's first page (Shelf, Circles, Messages, Events, Me), a swipe in from the right edge goes to the next tab and from the left edge to the one before, in the dial's order.
- Every opened page shows the same Back arrow at the top left, as well as the swipe and Android's back.
- Two separate shadow changes: a shadow under Reading now's curved line, and a little more shadow behind every book.
- A background sound while logging. It is off until tapped: a sound button on Log reading, whose first sound is a ticking timer, with a few others to choose from. It plays only while the timer runs.
- Members suggest a book, Imports Part 2 and Doodled pages kept with a book move into 1.2 (steps 5 to 7).

**Decided by the user (2026-12-23)**
- **Goals:** books this year, new authors this year, days a week, minutes a day (new authors took the place of pages, 2026-12-26).
- **Pop-up:** a setup step for new readers; for current readers with no goal, on the first open of 1.2, then each January (settled 2026-12-26; also for readers with a book goal, filled in).
- **A page:** always has a page number. It starts from blank paper or a photo of the real page the reader chooses to keep. It can hold a quote and highlights, and the reader can doodle on it.
- **3D:** only books with pages. The book view shows them slightly tilted with the page edges visible, and they open from the cover. A book without pages stays as it is today.
- **Lending:** the reader picks which pages, quotes and highlights go with the book. The borrower can send pages back, and they can be passed on in later loans.
- **Voice and fonts:** every word follows `docs/VOICE.md`, and new steps are written that way (branch `feat/brand-voice`). Colours come later: see the Inbox.
- **Scanned text:** flows as plain text and is edited freely, as in Apple's apps.
- Books with pages (step 7) takes the place of Doodled pages.

**Decided by the user (2026-12-24)**
- **Your copy (step 14):** an owned book keeps its own cover. A small round button on the cover shows it while another cover is on, and a tap puts it on everywhere.
- **3D:** any owned book wearing its own copy's cover, from photos of its front, spine and back. This replaces "only books with pages" above. Its edges are worn, not straight, and its pages open and turn.
- **Give back:** the borrower chooses what goes on to later readers, and whether with their name.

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
| 12 Circle data that always arrives | `feat/circle-doc-sizes` | nothing | `MeshService.ts`, `stores/circle.ts`, `DebugScreen.tsx` |
| 6 Imports Part 2 | `feat/imports-1.2` | the user's export files | `importSources.ts`, `importAny.ts` |
| 7a Add a page | `feat/book-pages` | 0b, 9 | `BookScreen.tsx`, `modules/page-text`, a migration |
| 7b The 3D book | `feat/book-3d` | 0b, 7a | `TiltCover.tsx`, `CoverDisplay.tsx` |
| 7c Lending pages | `feat/lend-pages` | 0b, 7a | `domain/loans.ts`, `stores/loans.ts`, `LendScreen.tsx`, `GiveBackSheet.tsx` |
| 8 Goals | `feat/goals` | 0b | `stores/library.ts`, `StatGrids.tsx`, `OnboardingNavigator.tsx`, `MainTabs.tsx` |
| 9 Scanned text as plain text | `feat/scan-plain-text` | 0b, 1 | `ScanPage.tsx`, `PageText.tsx`, `domain/pageText.ts` |
| 10 Demo and release | `chore/demo-1.2` | all | `demo.ts`, `CLAUDE.md` |
| 14a Your copy | `feat/your-copy` | its own mock-up | `BookScreen.tsx`, `EditionCarousel.tsx`, `stores/loans.ts`, migration 033 |
| 14b The 3D book | `feat/copy-3d` | 14a | `CopyScreen.tsx`, `BookScreen.tsx`, `EditionCarousel.tsx` |
| 14c What earlier readers left | `feat/copy-readers` | 14b | `domain/loans.ts`, `stores/loans.ts`, `LendScreen.tsx`, `GiveBackSheet.tsx` |
| 11 Search for a book | `feat/shelf-shadows` (user's choice) | its own mock-up | `LogScreen.tsx`, `AddBookScreen.tsx`, `bookLookup.ts` |

- Steps 1, 3 and 4 can run side by side. Step 5 comes after step 12 (user, 2026-12-30). Steps 7 to 9 are built in the order 9, 8, 7a, 7b, 7c. A step that needs an unmerged one branches from that branch and says so in its PR.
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
| Opening a cover (`CoverPullScreen.tsx`) | `BackBar` | from the left edge | yes |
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
**Where it stands (2026-12-26):** built on `feat/edge-swipes`, merged in #79. Tried on an iPhone, never on Android. Changing tabs is off on Android until the trial below. The full-size cover closes with the swipe too (user's decision). Whether it goes into 1.2 is the user's choice.

**The approved design**
- **Edges:** 24 points wide on each side. Between them every swipe is the page's own.
- **Changing tabs,** on a tab's first page only: the page follows the thumb a little (56 points at most). Let go, and the next tab slides in from that side in about 0.38 s, with no fade. Choosing a tab on the dial keeps today's fade (`TAB_FADE`).
- **The dial's two colours,** on a swipe only: the theme's main colour starts at the button's rim while the thumb moves. Let go and it closes to the middle (0.3 s). The button's own colour follows it in (0.13 s later, over 0.36 s), and the new tab's icon settles with a small spring.
- **Called off:** too short a swipe, or a flick back to the edge. The page and the colour go back to where they were.
- **First and last tab:** about 22 points of give, a spring back and a light haptic. No wrap.
- **Going back:** the left edge does what the page's Back does.
- **Reduce Motion:** nothing follows the thumb, and the tab changes with a quick fade.

**How it was built, each with its tests first**
1. **Android trial: still to do** (the user chose to build first and check Android later). With gesture navigation on, Android may take both edges for its own Back. Does a swipe from the right edge on a tab's first page reach the app, and one from the left? If not, stop and take the options to the user.
2. **Share the dial's tab change.** `go` in `NavDial.tsx` sends `tabPress`, lets an open Log reading page close first (`useLogPage`'s `leave`), then navigates. Pull it out so the swipe uses the same code.
3. **The gesture,** one file in `src/ui/`, drawn once in `renderDial` in `MainTabs.tsx`. The order is `gems`, so a reader's own order and hidden tabs are followed. It is off while the dial is hidden or its fan is open, while an overlay is up, and on any page that isn't its tab's first (`TAB_ROOTS`; a tab nothing has navigated in has no stack state, see `openScreen` in `NavDial.tsx`).
4. **The slide.** The tab navigator runs each scene from -1 to 1 by the **navigator's** order (Log, Circles, Messages, Events, Me), not the dial's. A slide taken straight from that comes from the wrong side for some tabs, so the side must come from the swipe. A tab opened for the first time mounts as it slides in: check it doesn't stutter.
5. **The two colours** on the dial's button. `CentreWipe` (`src/ui/`) opens outward and is the model; this one closes inward. The year (27) and Bloom faces must still work.
6. **The left edge goes back** on the pages in step 1's table and the overlays that draw their own Back. Each calls its own Back, so Log reading still keeps its session. The full-size cover has no Back, by the user's decision: ask before giving it the swipe. The cover pull stays shut mid-reveal. Pushed pages keep native-stack's swipe.
7. **At the edge it wins; elsewhere nothing changes:** Shelf's cover pan, Me's months, the page turns inside a book, the 3D book, the dial, and every sideways list (`FilterChips`, `CurrentReads`, `OpenShelf`, `ListWheel`).
8. **Docs and checks:** DESIGN, DEVIATIONS, F19 in the spec, the changelog, the folder READMEs, and numbered phone checks.

**Tests:** a swipe over real navigators (`NavDialTabs.test.tsx`'s way) lands on the right tab, both ways, in a custom order and with a hidden tab; both ends; called off; not on an opened page; Reduce Motion; each page's edge swipe calls its own Back. It counts as working only after a run on both phones.

### 2b. A main colour for every theme
Asked for by the user (2026-12-26): each theme has one main colour, used for the dial and its two colours, buttons, links and icons. Nothing is built. It can go before step 2 or after it.

**Chosen by the user from three options each**

| Theme | Main colour | Light | Dark | To do |
| --- | --- | --- | --- | --- |
| Old book | A, library blue | `#23395B` | `#9DB4DC` | none, as now |
| Sky | B, pink | `#B3186D` | `#FF9ECB` | change it, and its pressed shades |
| Mauve | not chosen | | | see below |
| Sage | A, forest | `#3D5A3A` | `#9FC599` | none, as now |
| Lavender | A, violet | `#5B2A86` | `#C3A0EC` | none, as now |

- **Where:** the `accent` and `accentPressed` of `themes.sky` in `src/ui/theme.ts`, and the table in `docs/DESIGN.md`. The colours above meet AA as words on their theme's page, leaf and soft fill; the pressed shades still need picking. `__tests__/ui/theme.test.ts` checks every pair.
- **Mauve gets a new, Stoddle themed name** (user's words: "Make them Stoddle themed"). Show two or three names, with the look of each, before building. The saved value stays `mauve`, so nobody's choice is lost; only the label changes, and the words in `src/domain/settingsSearch.ts`.

**Ask the user first**
1. "The color which you are using for the dark mode, I would like to be used for the light mode": is that Mauve only, or Sky's pink too? And does it mean the main colour, or the whole dark look?
2. If it is the main colour, it can fill buttons and the dial in light mode with dark words on it (Mauve 7.9:1, Sky 8.2:1). It can't be words or thin icons on the light page (under 2:1; AA asks 4.5 for words and 3 for icons). So those would need a darker partner, and the theme a colour for fills apart from the one for words. Show this in a picture.
3. Does "Stoddle themed" mean only the name, or the colours too? And only Mauve, or every theme's name?
4. The Inbox says Old book goes, for a yellow and a blue theme (2026-12-23). Picking its blue now may mean it stays. Which?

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
As 1.1's step 1b in `docs/PLAN-1.1.md`, F18 in the spec, a mesh feature, a two-phone check. Read the SDK types, the Offline Protocol skill and the spec's "SDK gotchas" first.
- Built after step 12 (user, 2026-12-30): suggestions add to the member document that step measures.
- **Built 2026-12-30** on `feat/suggest-book` after the user's yes to its pictures: 3 waiting per member, the reader's own copy in 3D on the form, and its photos going with the suggestion. Phone checks pending.

### 6. Imports Part 2 (from 1.1)
Readwise, LibraryThing, Libby and Kindle clippings, and highlights as quotes, as in 1.1's step 5. **Waits for real export files from the user.** A source without a real file doesn't get its own row.

### 7. Books with pages (F24)
Replaces 1.1's Doodled pages. No library card, no list of past readers and no signing (user's decision, 2026-12-20).

**7a. Add a page**
- **Add Page** in the book view: page number (required), then Paper or Photo. Then add a quote (typed, scanned or one already kept), mark highlights, and doodle: pen, highlighter, a few theme colours, eraser, undo.
- New `src/domain/bookPages.ts` (rules, tested), `src/data/bookPages.ts`, `src/stores/bookPages.ts`, and a `book_pages` table in the next free migration. Pages are sorted by number.
- Doodles are saved as strokes, not a picture, and drawn with Skia, which the app already has. Highlights are ranges in the quote, or highlighter strokes on a photo.
- A photo page needs a book you own or are borrowing (`canScanPages`). `modules/page-text` gains a way to save a cropped, smaller JPEG without location data. **Scan a page still deletes its photo** unless **As a photo** is picked in Add to your copy (2026-12-25).
- Deleting a page offers Undo. Merging doubled books moves its pages. Export and restore include them; Reset clears them.

**7b. The 3D book**
- Step 14b draws the 3D book, opens it and turns its pages (2026-12-24, user's decision: any owned book wearing its own copy's cover is 3D, not only books with pages). This step puts the pages you add among the ones inside.

**7c. Lending pages**
- `LendScreen.tsx` gains **Send with the book**: pages (highlights go with them), quotes, notes and words, all off at first.
- `GiveBackSheet.tsx` gains the borrower's pages, off at first, and says **"<name> can pass these on when they lend the book again."**
- New loan signals in `src/domain/loans.ts` list what is sent; each page then goes as its own file through the existing `sendFile`. The borrower asks again for any page that didn't arrive when the two phones next meet. A phone on 1.1 saves a loan signal it can't read as a chat message, so new data goes as extra fields on today's signals or as files, which 1.1 ignores.
- A page sent back shows "From <name>". The owner can remove any page.
- Read the SDK types, the Offline Protocol skill and "SDK gotchas" first. Needs a two-phone check, plus one with a phone still on 1.1.

**Privacy rule change, in the same PR as the code:** `CLAUDE.md`, `PRIVACY.md`, the spec and `docs/DEVIATIONS.md` will say that a page photo you add to a book is kept on the phone, and goes only to a friend you lend that book to, only when you tick it, over the nearby mesh.

Proposed, not the user's words: a page passed on to another friend says "From an earlier reader", without the name.

### 8. Goals (F22)
Built on `feat/goals` (2026-12-26) after the user's yes to its tenth draft. The rules are F22 in the spec, the look is in `docs/DESIGN.md`, and what changed from the first idea is in `docs/DEVIATIONS.md`. Phone checks pending.

### 9. Scanned text as plain text (F23)
Built on `feat/scan-plain-text` (2026-12-24) after the user's yes to its own mock-up, which was item 2 of step 0b. The user scanned pages on an iPhone and is happy with how they show; the Android check is pending.
- `paragraphsOf` in `src/domain/paragraphs.ts` turns the printed lines into paragraphs. It uses indents, gaps and short last lines, and mends split words with the existing `joinLines`. The page number and the running title are left out.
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

### 14. Your copy (F27)
Added by the user on 2026-12-24, with its own mock-up, and built before step 7. Numbers 12, 13 and F26 are used on `docs/sdk-0.35-plan`.

**14a. The copy and its button** (`feat/your-copy`)
- `book_copies` (migration 033), `src/domain/bookCopy.ts`, `src/data/bookCopies.ts`, `src/stores/bookCopies.ts`; `CopyButton.tsx` and `CopyScreen.tsx` in `src/features/log/`.
- Lending sends the copy's front.

**14b. The 3D book** (`feat/copy-3d`)
- A book wearing its copy's cover is drawn with Skia: front, spine, back and page edges, thicker with more pages. No edge is straight: chips, creases and uneven pages, more of them the more worn its Condition says it is.
- A drag that starts on the book turns it; one on a neighbouring cover turns the carousel. A tap on the pages opens the book from its cover, and a swipe turns a page. A tap on the cover opens Your copy.
- Spike it on the Android phone first, inside the scrolling book view. If it isn't smooth, stop and bring options.
- Reduce Motion: no flight and no page bend. Screen readers get Turn to Spine, Turn to Back, Open, Next Page and Previous Page.

**Photographing a book** (`feat/photograph-a-book`, on 14b; added by the user on 2026-12-24, with its own mock-up)
- A frame on the camera, the app's best guess at the four corners, handles and close-ups to correct them, and the picture straightened. For the copy's sides and any book's cover.
- The spine's photo sets the 3D book's thickness.

**14c. What earlier readers left** (`feat/copy-readers`)
- Give back gets two switches, both off: **Let later readers see these**, then **With my name**. The `giveback` signal gains an optional `pass: { later, name }`. What came back before this stays with the owner alone.
- Lend gets **What earlier readers left**, off. Once accepted, the spine, the back and what was chosen go as files through `sendFile`. The borrower's signals say which files it has, and the lender sends the rest again when they next meet.
- Privacy rule change in the same PR as the code: `CLAUDE.md`, `PRIVACY.md`, the spec and `docs/DEVIATIONS.md`.

### 12. Circle data that always reaches a new member
Planned on 2026-12-24 (`docs/sdk-0.35-plan`), and chosen on 2026-12-30 to come before step 5. Nothing on screen changes except the Debug screen.

**The problem.** In a circle, the SDK sends a whole document only up to 32 KiB. Over that it reports `data_doc_unsyncable` with `group_space_has_no_media_path`. Phones already in step get small changes and are fine; someone who joins later needs the whole document and never gets it. Read in the source of 0.36.0 (`crates/offline-protocol/src/protocol/data_sync.rs`), where the SDK's own test covers it. Not seen on a phone.

**12a. Measure**
- With the SDK's real engine on a Mac (its Python package), in Stoddle's own format: `p.<address>`, `rsvp`, `events` and `room`, light and heavy.
- `docSize(circle, doc)` in `MeshService.ts`, and the open circle's documents on the Debug screen, largest first, those over 24 KiB marked.
- **Stop and show the user the numbers.** They decide which parts of 12b are built.
- **Done 2026-12-30.** The numbers are in `docs/DEVIATIONS.md`. The user chose to split quotes and thoughts, and to leave meetup replies.

**12b. Split what needs it** (quotes and thoughts built 2026-12-30, phone check pending)
- **Shared quotes and thoughts:** once `p.<address>` nears 24 KiB, new ones go to `s.<address>.<n>`, each kept under 24 KiB. The oldest move out of a document already too big: written and flushed in the new place first, then removed from the old one. Items keep their key, so a copy in both counts once.
- **Meetup replies (`rsvp`):** every member writes there, so a split needs a design and the user's yes first.
- The fake gets the 32 KiB rule. Older phones ignore `s.` documents and miss only what is kept there, until they update.

## Inbox
The user's next 1.2 items go here first, with the date. Each becomes a step once its decisions are agreed.

- **Two new themes in place of Old book** (2026-12-23), to be worked out later, in the design stage. No code before the user's clear yes.
  - **Decided by the user:** Old book goes. A yellow theme and a blue theme take its place, made from the user's two palettes. Sky, Mauve, Sage and Lavender stay as they are. Each theme has one bright colour for buttons and the like.
  - **The user's colours:** yellow `#F3BE21` or navy `#202D5C`, each with `#D6C6B3` (Seed), `#756F6C` (grey) and `#2E2A26` (Ink). Sampled from the pictures: the cream background `#EBE6D4` and the brighter blue of the paint circle, about `#4A5EAA`.
  - **Proposed, not chosen yet:** Sunflower (yellow buttons with Ink text, cream page, Ink dark page) and Inkwell (paint blue buttons with cream text, cream page, navy dark page).
  - **Still to choose:** the page and button colours, the blue theme's buttons in dark mode (neither blue stands out on Ink or navy), both names, and which theme new readers start with.
  - **To watch:** yellow is too faint for words and icons on cream (1.4:1), so buttons need a colour of their own, apart from today's one accent. Readers on Old book need moving to a new theme. Every text pair must still meet AA.
  - The Figma screens file is made again with the new themes, after telling the user first.

Noted on 2026-12-24, for the next session. Nothing here is designed or built: each needs its open questions answered, then a mock-up and a yes.

**Your own pages in your copy** (joins step 7a; built on `feat/book-pages`, 2026-12-25, except drawing, tabs on the closed book and picking saved quotes)
- [x] If you own the book, you can add your own pages to it, among the ones earlier readers left.
- [x] An actual page of the book can be added when you have the copy with you.
- [x] You can scribble on the notes. Built on `feat/page-steps` (Write on a note).
- [ ] Bookmarks and similar things that stick out of the pages and can be placed anywhere.
- Proposed, not agreed: the empty page at the end opens Add Page.
- Answered on 2026-12-25: only the quotes and words the reader picks go inside, and tabs show on the closed book (next entry).

**What sticks out of the closed book** (user, 2026-12-25; built on `feat/closed-book-notes`, on top of `feat/lend-pages`). Phone checks are owed.
- [x] **Sticky notes stick out too:** a note that hangs over the page's edge shows on the closed 3D book, in flight and on Shelf, in its own colour and shape. One fully inside its page stays hidden.
- **Not with another cover on** (user, later on 2026-12-25, replacing "with any cover on"): only books you own have a 3D book, tabs and notes, and they show only while the book wears that copy's cover.
- [x] A book with a tab or a note always has a 3D book: an owned book with a cover no longer ends up without its copy's front.

**The 3D book, from Shelf and back, and Your copy** (user, 2026-12-25, for a future build; on top of `feat/book-pages`). The user answered the questions below. Pictures approved the same day; built on `feat/book-3d`, `feat/page-drawing` and `feat/lend-pages`. Phone checks are owed.
- Decided by the user:
  - [x] **One move from Shelf:** the book lifts off facing you, as it sits there, turns as it flies and lands with its spine showing. With no photo of the spine, it turns to the drawn one.
  - [x] **Back to Shelf:** from whatever angle it was left at, it turns softly to face you and settles into its place.
  - [x] **Page tabs** show on the closed 3D book and in flight, and stay visible on Shelf.
  - [x] **No hollow parts** at any angle, or while the book opens and closes.
  - [x] **Your copy:** the front, spine and back photos move under **Edit** at the very top. The page shows how many quotes, words and pages the book holds, counting everything saved for it.
  - [x] **Picking:** a tap on Quotes or Words opens the list, to pick which go in as pages. They never go in by themselves.
  - [x] **Photo of a page** is its own choice in Add a page, for a real page with a doodle on it, beside Scan the text and Blank page.
  - [x] **A faint light** of the cover's colour behind books you own, on Reading now only.
  - [x] **Drawing** on the pages you added.
  - [x] **Lending** (steps 7c and 14c): a borrower only adds to the book; the owner decides what is in it. The borrower's phone deletes what was lent once the book is back. A loan carries 20 pages at most.
- How each was built is in `docs/DEVIATIONS.md`.

**The book's Edit menu and Edit book** (pictures approved 2026-12-25; the menu is built on `feat/small-edit-menu`, on `feat/closed-book-notes`). Phone checks are owed.
- [x] The Edit menu is a list with an icon for each choice, 48 pt a row. Reading comes first, Remove from shelf is on its own at the end, and Change page, Move to and Your rating say what they are now.
- [x] The book's front cover rises out of the box beside its title and author, so you always know which book you are editing.
- [ ] Which choices could live somewhere else: to be brainstormed with the user. Nothing has moved.
- [x] The Edit book page has its cover beside the title, author and Change cover, as in the pictures (user's yes, 2026-12-26). Built on `feat/edit-book-cover`; phone check owed.
- Next feature after it: edge swipes, step 2, then 2b (user, 2026-12-26). The design is approved.

**From the phone test of main** (user, 2026-12-25)

The open questions below were answered on 2026-12-25:
- **Built:** the Android glitches (Shelf and turning the 3D book are smooth; opening and closing it are just short of the goal), the Bluetooth words hidden behind the status bar, names nearby that waited ten minutes, a lent book as a book of its own in its owner's cover, the switch for the page you're on (it starts on, so the page is still shared), and lending that always lists what can go.
- **Decided, after pictures and a yes:** Borrowed holds only books lent through Stoddle, which also stay on Reading now. A book that comes back has a tick for each thing, all ticked at first, and what is unticked is deleted. An unfinished page is a draft. The internet question is a step in setup. Visible nearby starts on for new readers only, with name, emoji and colour. Profile pictures get brighter colours.
- **Built from the approved pictures** (a tick in place of the plus), 2026-12-25, not run on a phone yet: the Borrowed shelf and the lender's 3D copy, What came back, Finish a page, the two setup questions, and the picture colours. What each does is in `docs/DEVIATIONS.md`.
- **Needs both phones:** the photo that didn't come back. It was giving back, from Android to iPhone.

The notes as they were taken:
- [ ] **Glitchy on Android only:** iPhone works all right (user, 2026-12-25). It was a release build, so a slow debug build is not the reason. The 3D book and the stationery were never measured on Android; the goal set for them was 95% of frames in 16.7 ms. Measure on the phone first, then fix. Open: which screens, and doing what?
- [x] **Internet permission:** make sure it is asked properly. Now the question usually comes only after a tap on a book, and offers Always allow there. Open: when should it be asked instead (during setup, for example)? The question lives in `features/lookupConsent.ts`; `BookScreen.tsx` asks it for a book's details.
- [x] **Bluetooth check:** with Bluetooth off, "the 2 lines at the bottom" stay as they are, when they should show that it is off. Open: which lines, on which screen and phone? To look at first: `stores/syncHealth.ts` reads the radio every 10 s and on return, and the dial's red mist and its "Bluetooth is off" capsule show only on nearby screens (`useMistTone.ts`), so not on Shelf.
- [x] **Show my name to people nearby is on by default** (Settings → Privacy, Visible nearby; decided by the user). It is off today.
  - This changes a privacy rule: phones in range that don't know you would get one profile's name, emoji and colour without you turning it on. `CLAUDE.md`, `PRIVACY.md`, the spec, `docs/DEVIATIONS.md`, the store's privacy answers and Reset settings change in the same PR.
  - Open: do people who already have the app keep their choice, and does setup say it is on, with a way to turn it off there?
- [x] **A Borrowed shelf:** another shelf on Shelf, called Borrowed. Each book on it shows its title and the person you borrowed it from.
  - Replaces "Borrowed books get no shelf" from 2026-12-02 (`domain/loans.ts`, `features/loans/LentShelf.tsx`). Lent, the shelf for books you have lent out, is the nearest thing to build from.
  - Open: does a borrowed book you are reading show on both Reading now and Borrowed, or only one? Where does the shelf sit? Can you add a book borrowed from someone without Stoddle, by typing their name? When does a returned book leave it?
  - Pictures and the user's yes come before code.
- [x] **A borrowed book is the lender's 3D copy:** on the borrower's phone, the 3D book is the book's main cover, and it can't be changed. Today the book view shows Give it back and "Open (name)'s copy", and the 3D book appears only after opening that.
  - Open: what the book wears once it is given back, if it stays in the borrower's library.
- [x] **The page you're on is not shared when a book is lent.** Today the borrower's phone sends its page to the lender by itself, and the loan shows it ("page 120 of 408"). This changes "The borrower sends back their progress" in `CLAUDE.md`, `PRIVACY.md` and the spec, in the same PR.
  - Open: is it never shared, or a choice that is off at first?
- [x] **Lending offers what to share:** words, quotes and so on. `LendScreen.tsx` has this already (Pages you added, Quotes, Words), but hides each one the book has none of, and all of it when there are none. The user didn't see it, so it needs to be plain on every loan.
  - Open: did the book lent in the test have any saved words, quotes or pages? If it did, this is a bug.
- [ ] **Bug: a chosen photo wasn't shared.** The user picked a photo page to go with a book, and it didn't reach the other phone. Cause unknown; the Android phone's log showed no error. To look at first: `stores/loanFiles.ts` (photos wait for the friend to be in range) and `domain/loanFiles.ts` (the size limit and the checks on arrival).
  - Open: was it lending or giving back, from which phone, and did the loan's card count it as sent?
- [x] **A book that comes back opens a full page of what is new:** the pages, quotes and so on that the friend added. The owner confirms before anything goes into the book. Now everything comes in without being confirmed, even after tapping that the book is back.
  - Open: is it one yes for everything, or a tick for each thing? What happens to what isn't accepted?
- [x] **A plus to finish a page:** when a page or a quote is being added, a plus mark confirms that it is complete and should go into the book. It can still be edited later. Now what is typed is saved as you go.
  - Open: is an unfinished page kept as a draft?

**From the phone test of the newest build** (user, 2026-12-26; an iPhone build of `feat/edit-book-cover`)

Notes only: nothing here is designed or built. Next session: go through them, ask the open questions together, then pictures and a yes before code.

Shelf
- [x] **Bug: the wrong title for a cover** (user, 2026-12-26). After reopening Stoddle, without force closing it, Reading now showed one book's cover with another book's title. It must not happen. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - To look at first: the cover comes from the shelf's own position (`BookShelf.tsx`), and what is under it from `selectedId` (`LogScreen.tsx`).

Setup
- [x] **Your own emoji:** the setup page has no way to add one. A tap on the text should let you change it. Rethink how this is built. **Built** on `feat/setup-picture`, with own letters and a colour dragged round the picture; pictures approved 2026-12-26, phone check pending.
- [x] **Check every setup page against its approved picture.** The Internet page (the 7th picture) looks nothing like it: the picture has rounded corners and a separate button for each option. In the app (screenshot, 2026-12-26) the three options are rows of one list with lines between them (`Group` in `InternetScreen.tsx`); the picture draws them with `opts` in its sources. The user expects other pages to differ too, so compare them all, side by side, and list every difference. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
- [x] **The books appearing** don't look nice. They should flow in faster and stay straight: "make use of the 3D thing" did not mean turning the book. The user: "Just the tab should be visible atop view."
  - Answered on 2026-12-27: it is Getting your shelf ready, and the books stay flat. See the notes of 27 December, below.
- [ ] **The walkthrough at the start** is to be rethought. Gems not explored yet show a star or something like it, and exploring them earns Bloom. It also prompts the reader to use swipes to get around.
  - Open: how much Bloom, and once for each gem?

Covers and the book view
- [x] **Find more covers:** the gradient doesn't look right. (The note said "find more color".)
- [x] **Opening a cover** is to be rethought as a whole, along with what lies to the left and right of the main cover.
- [x] **No rarity on covers:** Common and the rest go, as they sound vain.
  - Open: the tiers also set a cover's odds, stamp, foil and haptics (`src/domain/unlocks.ts`, `src/ui/tiers.ts`). Do only the names go, or all of it? Answered on 2026-12-27: all of it.
- [x] **Tapping the cover sometimes opens the full-size cover.** It shouldn't. A 3D book always opens only its 3D view. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - Open: what does a tap do on a book that isn't 3D?
- [x] **Holding a 3D book opens its settings:** "basically the edit book thing". Built 2026-12-27 as holding any cover.
  - Open: the small Edit menu, or the Edit book page? On Shelf, in the book view, or both? What does holding a book that isn't 3D do?
- [x] **Your copy's Edit also has the book's condition in it,** beside the photos of its front, spine and back. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
- [ ] **The colour of the pages can be chosen,** also in Your copy's Edit, and shows on the 3D book.
  - Open: which colours (white, cream, aged, and sprayed edges in bright ones)? Is it only the edges of the closed book, or the paper inside too? Does it go along when the book is lent?
- [x] **The guide in the camera is a dotted rectangle** when photographing a book's front, spine and back (`features/scan/PhotographBook.tsx`). **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - Open: does Scan a page get the same guide?
- [x] **A book with no photo of its spine or back asks for it.** Not on the 3D book itself (user), but somewhere it is seen. **Built** on `feat/add-a-book`, phone check pending.
  - Proposed, not agreed: a line under the 3D book in Your copy, naming what is missing and the Bloom for all three (next note). A tap opens the camera for that side, and the line goes once all three are done.
  - Open: can it be put away for good, by a reader who doesn't want to?
- [x] **Bloom for photographing a whole book:** earned once its front, spine and back are all done, not for each one. **Built** on `feat/bloom-for-photos` (PR #92, open): 20 Bloom. Phone check pending.

Stoddle picks
- [x] **No "Open the book"** on them (`BookScreen.tsx`). **Fixed** on `fix/phone-notes-1.2`, phone check pending.
- [ ] **Readers can add their own pages** to a pick. This changes "never owned or shared" for picks. The user also said "Stoddle picks are the accounts to keep", which probably means they are the reader's to keep: ask.
- [ ] **The pick's page is redesigned again,** with some quotes, words and notes on it.
- [ ] **More about the author,** on every pick and everywhere a pick shows.
  - Open: who writes it, and from what source? (Quotes are no problem: these picks are all out of copyright, and each has one checked line already, in `src/domain/quotedPicks.ts`.) Did "each book" mean the picks only, or every book on Shelf?
- [x] **The Stoddle picks shelf sits below Reading next** on Shelf. (The note said "Stadelbeck's", taken to mean Stoddle picks.) **Fixed** on `fix/phone-notes-1.2`, phone check pending.
- [x] **When a book of the reader's meets a pick** (seen with Pride and Prejudice) and they answer that it is the same copy, the book wears the cover found by its ISBN, not Stoddle's own cover for the pick. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - When it happens (user): sometimes, after adding both Stoddle picks and the demo. To look at first: which books are in both (`src/domain/demo.ts` and the picks), and whether the order they are added in matters. The demo has one doubled book on purpose, to show the question; a pick shouldn't add another.
  - Open: is Stoddle's cover kept as another cover to switch to, or dropped? What if the ISBN has no cover?

Adding a page to a book
- [x] After drawing, **a round button with a tick at the bottom** finishes that step. (The note said "circle mark".) It then offers stickers and the rest, which can be skipped. **Built** on `feat/page-steps`, phone check pending.
- [x] **Bug: moving a sticker draws on the page.** Drawing and adding things are to be two separate steps: while drawing, no tabs, stickers or notes can be added or moved; once drawing is done, they can, and a finger no longer draws. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - Decided: they can go back to drawing at any time, and what is on the page stays put meanwhile.
- [x] **It should be plain that a paper can be moved:** when one is added, it flies in and settles into place. **Built** on `feat/page-steps`, phone check pending.
- [x] **Then the whole page is shown,** and the reader adds it to the book from there. **Built** on `feat/page-steps`, phone check pending.
- [ ] **Bookmarks** join the things you can add to a 3D book. Asked for on 2026-12-24 too ("Bookmarks and similar things that stick out of the pages", above), and still not built.
  - Two kinds (user, 2026-12-26): loose bookmarks you add, and **ribbon bookmarks** fixed to the spine, as in a bound book, which lie between the pages and mark your place.
  - Open: does the ribbon move by itself to the page you're on, or do you place it? One ribbon a book or more, and in which colours? Does its end hang out of the closed book, on Shelf too?

Goals for the year (2027)
- [x] **Once the goals are filled in, the year doesn't show again** on the dial's button. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
- [x] **Going back to a question:** a tap on a gem already answered goes back to it, and so does a swipe from the edge. **Built** on `fix/phone-notes-1.2` and `feat/edge-swipes`, phone check pending.
- [x] **Bug: numbers are cut off on the right** on the last page of the goals, "That is 2027, then." (screenshot, 2026-12-26). The 3 of 13, the 6 and the 0 of 30 lose their right side in a straight line; the 4 is whole. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - Likely cause, not tested: Shrikhand leans to the right, past the width the text is given, and the number is set hard against that edge (`goalResult` in `GoalsFlow.tsx`). Give it room on the right, and check every other place with these figures: the number being dragged, the year on the dial and on Me's card.

Getting around
- [ ] The user likes the swiping.
  - Open: which swiping? The edge swipes (step 2) are not built, so it isn't those.

Adding a book
- [x] **The plus on the dial** (Add a book) still opens the old Add a book page. It should ask straight away: type it in or scan it. **Built** on `feat/add-a-book`, phone check pending.
  - Open: does typing use the new Paste a list way (type a title, it is looked up, tick or cross)? Where do the old page's other choices go?
- [x] **After scanning a book, the reader picks where it goes** (which shelf). **Built** on `feat/add-a-book`, phone check pending.
  - Open: when several books are scanned in a row, is it asked for each, or once for all of them?
- [x] **After scanning a book, the reader is asked to photograph its front, back and spine.** Now the scan puts it straight on a shelf and nothing more is asked. **Built** on `feat/add-a-book`, phone check pending.
  - Proposed, not agreed: scan, pick the shelf (the note above), then the photos, which can be skipped. A skipped side is asked for again later ("A book with no photo of its spine or back", under Covers).
  - Open: only for books the reader owns, since only those have a 3D copy? So does it ask "Do you own it?" first? What about several books scanned in a row?
- [x] **Search stops at 20 books,** and more come only after a tap. Now the next five load as the list nears its end, up to 100. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - It changes the Search rules in `CLAUDE.md` (Open Library) and F25 in the spec, in the same PR. It also sends Open Library fewer requests.
  - Open: how many more does each tap bring (20 again?), and does the limit of 100 stay?
- [x] **Look for the same thing elsewhere:** anything that keeps calling, loading or trying again by itself with no limit. **Fixed** on `fix/phone-notes-1.2`, phone check pending.
  - A quick look on 2026-12-26: Search is the only list that loads more as you scroll. It does have an end, but one scroll can ask for several pages in a row, when a page brings only books already listed (`load` in `stores/bookSearch.ts`).
  - Not checked yet, each needs its limit found and tested: missing covers, asked for at launch, on Shelf, on return and back online (`stores/library.ts`); `COVER_RETRY_WAITS_MS` (`data/bookLookup.ts`); circle covers asked for again every minute (`stores/circleCoverSync.ts`); lending's resends, every 10 and 2 minutes (`stores/loans.ts`, `stores/loanFiles.ts`); the mesh starting again (`stores/syncHealth.ts`); the events check every 30 s (`stores/events.ts`).

Messages
- [x] **The friends bar at the top does more:** the ring round a friend shows what they are waiting for you to accept. A tap opens a page of everything pending from that person, to accept or deny quickly, such as with a swipe left or right. To be thought through together.
  - **Built** on `feat/friends-bar` (F28), pictures approved 2026-12-26, phone check pending. As agreed:
    - The ring is split into parts, a colour for each kind of thing waiting: a book they want to lend or are giving back, an unread message, a request (friend or circle). Nothing waiting: a thin, quiet ring.
    - Nearby becomes a small green dot on the picture. Today the ring is green for nearby and grey for away.
    - Friends with something waiting come first, then those nearby, then the rest.
    - A tap opens one page with everything from that friend, to accept or decline with buttons or a swipe, and the way to the chat. With nothing waiting, it opens the chat.
    - It uses only what is on the phone. Nothing new is sent.

**Books at their real size on Shelf**
- [ ] Books differ in size. When a book's real size is known, from scanning it or from its details, Shelf shows it at that size next to the others.
- Open: a straightened photo gives a book's shape but not its size in centimetres, so where does the size come from (book details, typed in, something measured beside it)? What does a book of unknown size look like? How far may very small and very large books differ before Shelf's layout, flights and titles suffer?

**From the phone test of main with all of 1.2 so far** (user, 2026-12-27; an iPhone build of d2f2246)

Notes and a plan only: nothing here is designed or built. **All of it goes into 1.2 (user's decision), so 1.2 goes to testers once it is done, not by 28 December.** The user answered the questions below the same day; what is marked Proposed is not agreed yet.

Small fixes, clear enough to build without pictures
- [x] **The camera's guide is dashed, not dotted,** when photographing a book's front, spine and back. This replaces the dotted rectangle asked for on 2026-12-26. **Built** on `fix/phone-notes-2026-12-27`, phone check pending.
  - Where: `strokeDasharray={[0.1, 9]}` in `features/scan/PhotographBook.tsx`, and the words "dotted rectangle" in the changelog.
- [x] **Shelf's arrow turns into an up arrow in its place.** The arrow under Reading now opens the book's details. Once open, an up arrow stays at the very spot that was tapped and closes them again. The arrow at the bottom of the details stays where it is too. **Built** on `fix/phone-notes-2026-12-27`, phone check pending.
  - Where: `BookTiles.tsx`. Today there is one arrow, and it moves to the bottom as the details open.
- [x] **The bar under the middle book sits a little lower on the smaller shelves** (every shelf but Reading now). It sometimes touches the tabs, strips and notes that stick out of a book. **Built** on `fix/phone-notes-2026-12-27`, phone check pending.
  - Where: `mark` in `BookShelf.tsx`. Check it against the longest tab at a book's foot, and that the title under it still has room.
- [x] **Setup's picks page says what they are.** "Some famous books to start?" is wrong: they are Stoddle picks, chosen from the genres the reader likes. **Built** on `fix/phone-notes-2026-12-27`, phone check pending.
  - Proposed title: "Your Stoddle picks", with "Chosen for you from Classics and Poetry, which you like." under it (`picksFrom` in `domain/picks.ts` writes that line already).
  - Where: `PicksScreen.tsx`. Look for the same idea elsewhere: "The books Stoddle put on your shelf to start with" in `ReadingSettingsScreen.tsx`. Words follow `docs/VOICE.md`.
- [x] **Getting your shelf ready: the books stay straight.** The two rows that pass while the covers come in turn up to 30 degrees toward the screen's edges. They are always seen flat, from straight above. **Built** on `fix/phone-notes-2026-12-27`, phone check pending. They also pass faster, 40 points a second in place of 26.
  - This is the screen the user means by "the books appearing" in the notes of 26 December (Setup, above), and it answers the open question there.
  - Dragging a row back was built too, and taken out the same day at the user's request.
- [x] **Long publisher names are shown in full.** They are cut off after two lines on Shelf and three in the book view. **Built** on `fix/phone-notes-2026-12-27`, phone check pending.
  - Where: the Published tile in `BookTiles.tsx`. Check it with a very long name, the year after it, and the largest text size, with the tile beside it as tall.

Pictures and a yes first
- [x] **Making a page is one walkthrough,** whichever way it starts: Blank page, Photo of a page or Scan the text. **Built** on `feat/page-walkthrough`, pictures approved 2026-12-27, phone check pending.
  - The order: write, photograph or scan, then draw, then stickers, then the whole page, then where it goes, then Put in the book.
  - **Stickers are a step of their own,** always offered before the page is added, and can be skipped. Today the packages only lie under the page. As the step opens, the page shrinks into a corner at the bottom and the stationery takes the whole screen, as the store does when a package is tapped (user, 2026-12-27). **Add to page** brings the page up out of the corner with the thing on it. Proposed: **Add more** tucks it away again.
  - **While writing, the tick never overlaps the keyboard** (user, 2026-12-27). Today it rides just above it (`KeyboardStickyView` in `PageEditor.tsx`), so check the gap on a phone. Drawing can be skipped too, and going back to an earlier step still works.
  - **"Which page is it?" goes.** Where the page belongs is asked last: **At the front**, **On a page**, which then asks for the number, or **At the back**. The number is the page itself, not the one before it: 58 makes it page 58. It is picked on a small wheel that shows one number above and one below, or typed after a tap on it (user, 2026-12-27). So a first page with no number printed on it, a dedication say, needs none.
  - Where: `domain/pageSteps.ts` (a photo starts at adding things today, and writing goes past drawing), `PageEditor.tsx`, and the question in `InsideCopy.tsx`, asked before the page is made. Scan the text comes through `usePageScan`.
  - Settled: the front is kept as page 0 and the back as page 1,000,000 (`domain/pagePlace.ts`), so nothing changes in the database, in lending or in exports. 1.1 has no pages, so no older phone reads them. A draft waits on the page being read, and shows no number.
- [x] **The book view is rethought.** **Built** on `feat/book-view`, pictures approved 2026-12-27, phone check pending. The 3D book comes first. The book view is the page a book opens to from Shelf (`BookScreen.tsx`), not Your copy's.
  - **In the middle:** the 3D book, or the current cover if the book has no 3D copy.
  - **On the left:** the other covers you have, stacked like cards. A tap on the stack opens it out to the left, and you scroll to pick one.
  - **On the right:** only a plus, with a dashed edge. It does what the card there does today: finds more covers, then opens one for Bloom.
  - The same for books with and without a 3D copy.
  - **No gradient:** the foil on the card, and the whole page where a cover is opened, use the theme's plain colours. Bloom's own pages keep their sky.
  - This answers "Find more covers: the gradient doesn't look right" and most of "Opening a cover is to be rethought as a whole", both from 26 December.
  - **How a cover opens is rethought too** (user, 2026-12-27, asked which way every cover should open: "Rethink this. What else can we add to show a new cover?"). Until pictures are approved it opens quietly, with one tap felt. The user turned down a dust jacket, a parcel and a bookshop shelf, and chose **Peel it off** the same day: the old cover comes off from the corner, under your finger, and the new one is beneath it.
    - **The plus gets one cover, with nothing to choose between** (user, 2026-12-27). `CoverPullScreen.tsx` opens first and loads it, then the peel starts. The row of sealed posters goes, and so does "2 of 3" on the book's own page.
    - Proposed: the Bloom is spent as the peel starts. A cover that doesn't load says so there, with Try again, and spends nothing.
    - The 3D copy is always shown on the left while another cover is on, by itself, with the other covers further left; it is never one of the stack (user, 2026-12-27, after trying it on a simulator).
    - An opened cover never goes on the 3D book (user, 2026-12-27): 3D is only for copies you own, scanned, and can lend. The flat cover is what peels.
  - To show in the pictures: where the price, "2 of 3" while covers download, and "Not enough Bloom yet" go; the stack with one cover, with many, and with none; how a cover is put on; dark mode; the largest text size.
  - Where: `EditionCarousel.tsx`, `FindMoreCard.tsx`, `PullCard.tsx`, `CoverPullScreen.tsx`, `UnlockReveal.tsx`, `ui/Foil.tsx`.
- [x] **Rarities go, all of it:** the names, the stamps, the foil, the odds and the different feel. Every cover opens the same way. This answers the open question under "No rarity on covers" (26 December). **Built** on `feat/no-rarities`, phone check pending. The sealed card's foil waits for the book view's pictures.
  - The price doesn't change: every cover already costs 20 Bloom. The note of 26 December says the tiers set the price, which is wrong.
  - Covers already opened stay, with their dates; only the rarity isn't shown.
  - Proposed: the database column and old exports stay readable, and nothing new is written there. No migration that drops anything.
  - Where: `domain/unlocks.ts`, `domain/celebrations.ts`, `ui/tiers.ts`, `CoverTiles.tsx`, `CoverAdmire.tsx`, `PosterPicker.tsx`, the Bloom words, `docs/SPEC.md`.
- [x] **Genres, then subjects, in Book details.** **Built** on `feat/genres`, pictures approved 2026-12-27, phone check pending. First the genre in Stoddle's own genre names, then a few tidied subjects as small labels, with no repeats and no library codes.
  - Today it is one line of up to 8 subjects as Open Library words them (`readableSubjects` in `domain/bookLookup.ts`, shown in `BookTiles.tsx`).
  - Proposed: a tested list in `src/domain/` that turns Open Library's subjects into Stoddle's genres. A book none of them fits shows no genre, not a guess. It uses what is on the phone already, with no new lookup.
  - A book shows every genre that fits it, three at most (user, 2026-12-27).

To talk through first
- [x] **Haptics, first in setup, then more prominent through the whole app.** **Built** on `feat/haptics`, phone check pending. The user chose moments and choices: every choice, step, tick, thing that lands and thing that finishes. Plain buttons and links stay silent.
  - **The list, gone through with the user on 2026-12-27.** Built last, so it covers the new screens too.
    - Setup: a light tick for the next step, a softer one for going back and for skipping, and a knock as the 3D book lands.
    - The app: a knock as a book is moved to another shelf, a light double tap as a book, a page or a message from a friend arrives while Stoddle is open, and a knock as the 3D book lands in the book view and back on Shelf.
    - Choices get firmer everywhere: `haptics.choose` goes from light to medium.
    - Not a choice in a pop-up menu: the user left it out.
  - Felt already: a card, genre, language or colour chosen, a barcode read, a photo taken, Your shelf is ready, You're in, a page put in the book, a sticker landing, a tab changed by a swipe, a goal's number passing ten, and a message sent.
  - Steps have none today; `SetupPage.tsx` is the one place for all of them. The names stay in `src/ui/haptics.ts`, and the Haptics switch in Settings turns all of it off. Try it on the phone.

The order to build it in, each on its own branch, one on top of the other
1. `fix/phone-notes-2026-12-27`: the six small fixes. **Built 2026-12-27.**
2. One set of pictures for the page walkthrough, the book view, ways to open a cover, and genres. Wait for a clear yes on each. **Drawn 2026-12-27, waiting for the user's answers.** To settle with them: whether the 3D book wears another cover that is put on (today the book goes flat), and whether anything below the cover changes.
3. `feat/no-rarities`, before the book view, so the new view is never built around them. **Built 2026-12-27.**
4. `feat/book-view`.
5. `feat/page-walkthrough`.
6. `feat/genres`.
7. `feat/haptics`, last, so it covers the new screens too. **Built 2026-12-27.**
8. The demo shows each new state (`makeDemo`), then the phone checks, then the release.

**Tried on a simulator by the user on 2026-12-27:** the book's page, making a page and genres look good. One change is noted for later, not built:

- [x] **Getting your shelf ready: take out the scroll that was added** (dragging a row back). The user's words: "User cannot tap the books, it just keeps scrolling." The books staying flat and the faster speed weren't mentioned. Answered the same day: a tap on a book does nothing, and the rows keep drifting by on their own. **Built** on `fix/shelf-ready-no-drag`, phone check pending.

### Notes from the phone test of 1.2, 27 December

**Redesigns approved from pictures, 27 December** (built on `feat/phone-redesigns`, in this order):

1. [x] Setup: Theme (the list with each theme's three colours, and System, Light, Dark), How do you read? (format and pace), In which languages?, Beyond books?, and Who sees what? after Visible nearby. The round steps stay at six; pages that belong together share one.
2. [x] My code: one plain card with your picture standing over its top edge, name, handle and the code, then Copy address, and My code / Scan at the foot. The address itself isn't shown. The circle's code: a card in the circle's colour, or its painting, with its name, its readers and the code. No borders on either.
3. [x] Add a friend: people nearby, Scan their code and Show my code; then what they will see and for how long, on one page; waiting; friends. Requests and renewing look the same.
4. [x] A book's page: the other covers and the plus stand whole and small at the screen's edges, level with the book. A sideways swipe brings a cover in from the edge: it grows and takes the middle.
5. [x] Edit book holds everything: cover, details, your copy, your reading, lists, look up again, Remove. The pop-up keeps Log reading, Mark as finished, Move to and Edit book. Your copy's Edit opens the same page.
6. [x] Lending: sizes and a time before sending, and in the offer; a waiting screen (stay near, a progress bar, each part), out of reach, and an end on both phones once both know; a small ring while it goes on elsewhere, also when circles catch up. Give back uses the same screens. Offer and Accept are the two confirmations.

- [x] **Setup: bring back the pages it had before.** (Built 27 December on `feat/phone-redesigns`.) The user misses languages and the other pages; "the previous onboarding was better, where you used to select languages etc."
  - Left out by 1.2's setup: theme, how you read (format, pace, languages), interests ("Beyond books?"), and Who sees what. The old pages are in `src/features/onboarding/` at tag `v1.1.0-beta.2`; the answers still exist in Edit profile and Settings.
  - Open: all four, or only some? Do they take the new setup's look, one question to a page?
- [x] **Setup: no goals.** "How many books etc." should not be asked there (`GoalsScreen.tsx`, `goals` in `domain/setupFlow.ts`).
  - Answered: they wait to be opened, in January too. **Built** 2026-12-27 on `feat/phone-test-notes`.
- [x] **Everything that can be edited on a book is in one place,** a single option, not spread over Edit book, Your copy's Edit and the cover choices.
- [x] **Holding a book's cover, anywhere in the app, opens its edit menu,** the one that pops up. Today only the covers on Shelf do. This replaces "Holding a 3D book opens its settings" (26 December).
  - **Built** 2026-12-27 on `feat/phone-test-notes` for every book on your own shelf, flat or in 3D. Not on a circle's book you don't read, the fans on Me's wheel (a tap opens those shelves), or pages where you choose a book or edit its cover.
- [x] **On a book's page, the other covers and the Bloom plus sit further out,** at the left and right edges. They get in the way of the book now (`CoverStack`, `CoverPlus.tsx`).
- [x] **100 Bloom for everyone who updates.** Once a phone, as a row in the ledger with its own key, so a restore or a second launch doesn't pay twice.
  - Answered: everyone, new installs too. **Built** 2026-12-27 on `feat/phone-test-notes`.
- [x] **My code and the circle's code are redesigned** (`MyCodeSheet.tsx`, `CircleCodeScreen.tsx`): they look old. Pictures and a yes first.
  - My code also offers scanning a friend's code.
- [x] **Add a friend, and pop-ups like it, are redesigned** (`AddFriendSheet.tsx`). The gem opens a pop-up for scanning their code now.
- [x] **An indicator whenever two phones exchange data,** (built 2026-12-27 on `feat/phone-redesigns`, phone check pending) showing how much is left, perhaps a ring. Also while lending (the note said "landing"), if something is still being sent.
  - **What the SDK offers** (0.35.1, read 2026-12-27): `file_progress` gives chunks sent, their total and a percentage, but only for a file, and it counts chunks *sent*. Nothing in its types reports progress to the receiving phone, nor for messages and circle documents.
  - So the sender can show a true ring for the whole loan; `loanFiles.ts` already adds it up, but only the loan's card shows it. The receiver can be told by our own signal how many files are coming, and fill its ring a file at a time. For messages and circle data: a sign that something is moving, without an amount.
  - **It could also be much faster:** `requestFastLink` moves two phones onto Wi-Fi between them. The SDK says 1 MiB takes minutes over Bluetooth and seconds over that. One of the two must be an Android phone. On an iPhone it asks first, takes the phone off its Wi-Fi meanwhile, ends when the app is left, and needs Apple's Hotspot Configuration entitlement. Stoddle has that part of the SDK on for Android only (`docs/DEVIATIONS.md`), so the iPhone side would be new. To be tried on both phones.
- [ ] **Bug: a lent book arrived as another version** (fix built 2026-12-27 on `fix/lending-sends`, phone check pending)**.** Android to iPhone: the book was scanned, in 3D and owned, but the iPhone showed a different one. The user expects the front, spine and back photos to come with it.
  - They are meant to: `packLoan` packs all three with every loan, and they set out one at a time once the friend accepts and is in range. A cover looked up on Open Library can show until the front arrives.
  - Not known: whether the photos were still on their way, or never came. To find out first. Open: does the iPhone show the right book now?
- [x] **The copy you lend moves to the Lent shelf.** A lent book was still on Reading next. It leaves the shelf it was on, and a message says it is moving to Lent.
  - A title can be on two shelves only as two copies: the one you lent on Lent, and another, such as one borrowed from a friend, on Borrowed, Reading now or in a circle. The copy lent is never on Reading now or Reading next.
  - Proposed: it moves when the friend accepts, not when it is offered, and goes back to its old shelf when it is home, with its progress, dates and rating untouched.
  - Answered: it moves when the friend accepts, and both messages show. **Built** 2026-12-27 on `feat/phone-test-notes`: the line on the Lend screen, and the notification when the friend has it.
- [ ] **Bug: no names nearby** (fix built 2026-12-27 on `fix/lending-sends`, phone check pending)**,** with Visible nearby on on both phones. This was thought fixed (`fix/nearby-names`). Cause not known. What the code allows (`stores/hello.ts`):
  - A phone sends no hello to someone it holds as a friend, or shares a circle with (`knowsYou`): their name should come from the friend's card or the circle. If only one side holds the friendship, the other never gets a name. A book was lent between these two phones the same day, so they were friends: look here first.
  - A hello is also dropped, without a word, when the two clocks differ by more than a minute, or when it is over an hour old.
  - The Android phone's log had Bluetooth links being made that afternoon, but says nothing about hellos. The Debug screen should show each one sent, taken or dropped, and why.
  - Open: which phone, which screen, and what showed in place of the name?
- [x] **Lending says how much is sent, its size, and how it goes.** (Built 2026-12-27 on `feat/phone-redesigns`, phone check pending.) (The note said "a Blend book", taken to mean a lent book.) Goes with the indicator above; pictures and a yes first.
  - Before lending: what goes (cover, spine, back, pages, quotes, words) and the total size, which changes as things are ticked. The phone holds all of it, so the size is known before anything is sent.
  - How: phone to phone over Bluetooth, or over Wi-Fi between the two if the faster link is built. The SDK's `transport_switched` event says when the way changes; whether it is exact for one file is to be tried on the phones.
  - While it goes: sent so far out of the total. The same on Give back.

### After the phone tests, 28 December

- [x] SDK 0.36, no stranger devices, sync only on a tap, smaller notifications: `chore/sdk-0.36` to `feat/dial-rings`. Phone checks pending.
- [x] Hellos run out, lending's progress is never queued, an offer taken back is dropped, and Take back on a message: `feat/sdk-0.36-uses`. Phone checks pending.
- [x] Visible nearby off hides the phone, asked once at the first Start sync, and the note that sync waits: `feat/hide-nearby`. Phone checks pending.
- [ ] Active circles: parked (`docs/IDEAS.md`).

**Wi-Fi Direct** (user, 2026-12-30: "We'll also be implementing Wi-Fi Direct soon")
- [ ] To be built soon. Nothing is designed yet: it needs a design, the user's yes and a two-phone check. What is known:
  - The SDK's Wi-Fi Direct transport is already on for Android (`OfflineMeshService.ts`). By the SDK's guide, its groups form only between Android phones.
  - Not used yet: `requestFastLink`, which moves two phones onto Wi-Fi for something large, such as a loan's photos. One of the two must be an Android phone. An iPhone asks first, leaves its Wi-Fi meanwhile, and needs Apple's Hotspot Configuration entitlement.
  - Open: is it these faster links, Android to Android only, or iPhones too?

## Verification

- `npm run typecheck`, `npm run lint` and `npm test` on every PR. New tests: `edgeSwipe.ts`'s rules; every page in step 1's table has its arrow; when a sound plays; when the goals are asked (first open, New Year, time zones) and each goal's progress; paragraphs from the scan samples in English and Devanagari; page rules; old and new loan signals; the pages migration; export and restore.
- **By hand on both phones** (numbered steps in each PR): back by arrow, swipe and Android back on every page in the table; changing tabs by swipe in both directions, at both ends, with the dial in a custom order; the edge doesn't break Shelf's cover swipe or Me's months; Android with gesture navigation and with the three buttons.
- **Sounds:** with the silent switch on and off, with music playing in another app, with headphones, locking the phone, and a call coming in.
- **Pages, goals and scanned text:** editing and selecting a scanned page; the pop-up on a new install and on an update; adding, drawing on and turning pages; lending pages and giving them back, including walking apart midway, and with one phone still on 1.1.
- Check every changed screen in light and dark, at the largest text size, with Reduce Motion, VoiceOver and TalkBack.

## Risks

- Android's gesture navigation owns both screen edges: the tab swipe may need another start point there (step 2's spike).
- Edge swipes can clash with Shelf's cover pan, the dial and horizontal scrolls.
- Audio sessions behave differently with other apps' music and calls on each platform.
- Sound files make the app larger.
- Steps 7 to 9 make 1.2 much larger, and step 7 is the biggest part. 7a, 7b and 7c are separate branches, so lending pages can move to a later release if needed.
- Photos are far larger than covers and will be slow over Bluetooth, so progress is shown per page.
- The page turn may be slow on Android, hence the spike.
