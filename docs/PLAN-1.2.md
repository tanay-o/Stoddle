# Stoddle 1.2 plan

## Context

1.1.0 (build 38) is with testers. 1.2 starts with how the app moves: a way back on every page, swipes for going back and for changing tabs, more depth on Shelf, and a sound to read to. It also carries the three items moved out of 1.1. The user adds to this release as it goes: new items land in the **Inbox** at the end, and become steps once agreed.

**Decided by the user (2026-12-22)**
- On any page you opened (a book, a chat, Settings), a swipe in from the left edge goes back.
- On a tab's first page (Shelf, Circles, Messages, Events, Me), a swipe in from the right edge goes to the next tab and from the left edge to the one before, in the dial's order.
- Every opened page shows the same Back arrow at the top left, as well as the swipe and Android's back.
- Two separate shadow changes: a shadow under Reading now's curved line, and a little more shadow behind every book.
- A background sound while logging. It is off until tapped: a sound button on Log reading, whose first sound is a ticking timer, with a few others to choose from. It plays only while the timer runs.
- Members suggest a book, Imports Part 2 and Doodled pages kept with a book move into 1.2 (steps 5 to 7).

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
| 5 Suggest a book | `feat/suggest-book` | nothing | `stores/circle.ts`, `AddCircleBookScreen.tsx`, `notices.ts` |
| 6 Imports Part 2 | `feat/imports-1.2` | the user's export files | `importSources.ts`, `importAny.ts` |
| 7 Doodled pages | design artifact first | the user's yes | see step 7 |
| 8 Demo and release | `chore/demo-1.2` | all | `demo.ts`, `CLAUDE.md` |

- Steps 1, 3, 4 and 5 can run side by side. A step that needs an unmerged one branches from that branch and says so in its PR.
- Only the user can do these: phone checks, the mock-up's yes, and the real export files for step 6.

## Steps

### 0. Mock-up first
One private design artifact, in light and dark, for steps 2 to 4:
1. Changing tabs with a swipe: where the edge starts, how far the page follows the thumb, and the bounce at the first and last tab.
2. Shelf before and after: the shadow under the curved line (3a) and the shadow behind the books (3b), shown apart so each can be judged on its own.
3. Log reading with the sound button, off and playing, and the list of sounds.

Step 1 keeps today's Back arrow, so it needs no mock-up.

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

### 7. Doodled pages kept with a book (from 1.1)
As "Next: mock-up for 1.2" in `docs/PLAN-1.1.md`: the mock-up comes first, and building waits for the user's clear yes and the agreed exception to "page scans are deleted" and "photos never travel", written into `CLAUDE.md`, `PRIVACY.md` and the spec. It needs a two-phone check.

### 8. Demo and release
- Check the steps together and fill the demo's gaps.
- 1.2.0 (features take a minor version), only when the user says so, through `scripts/bump-version.sh`.

## Inbox
The user's next 1.2 items go here first, with the date. Each becomes a step once its decisions are agreed.

- (empty)

## Verification

- `npm run typecheck`, `npm run lint` and `npm test` on every PR. New tests: `edgeSwipe.ts`'s rules; every page in step 1's table has its arrow; when a sound plays.
- **By hand on both phones** (numbered steps in each PR): back by arrow, swipe and Android back on every page in the table; changing tabs by swipe in both directions, at both ends, with the dial in a custom order; the edge doesn't break Shelf's cover swipe or Me's months; Android with gesture navigation and with the three buttons.
- **Sounds:** with the silent switch on and off, with music playing in another app, with headphones, locking the phone, and a call coming in.
- Check every changed screen in light and dark, at the largest text size, with Reduce Motion, VoiceOver and TalkBack.

## Risks

- Android's gesture navigation owns both screen edges: the tab swipe may need another start point there (step 2's spike).
- Edge swipes can clash with Shelf's cover pan, the dial and horizontal scrolls.
- Audio sessions behave differently with other apps' music and calls on each platform.
- Sound files make the app larger.
