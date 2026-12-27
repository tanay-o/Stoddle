# src/features

Screens, by area. Each area has a navigator (a native stack) and its own README.

| Folder | What |
|---|---|
| `log/` | The personal library: Log, the book view, opening a cover, adding and importing books |
| `me/` | Me (your profile page), Settings and their screens, Bloom |
| `messages/` | The Messages tab (1.0.0): the inbox, New message and direct conversations |
| `people/` | A person: their page, the profile sheet, the friend button |
| `chat/` | Bubbles, the composer and time lines, shared by circle chat and direct messages |
| `circle/`, `circles/`, `home/` | Circles: the list, a circle's chat and info, creating and joining |
| `events/` | Meetups and check-in |
| `onboarding/` | First launch: welcome, name, permissions |
| `goals/` | The reading goals (F22): the questions, their host over the dial, Me's card and the year on the dial |
| `scan/` | The QR scanner, Scan a code (0.12.0) and Scan a page (1.1) |
| `notices/` | The bell's Notifications screen and the notice row People shares (0.12.0) |
| `walkthrough/` | The walkthroughs' dimmed overlay, the targets screens mark, and the visit and milestone hooks (spec F10) |

Top-level files: `MainTabs.tsx` and `NavDial.tsx` (the nav dial in place of a tab bar, with `DialReadout.tsx` naming what the thumb is on; it steps aside for Log reading's disc and shows ⏸ while a session waits),
`goToTab.ts` (the one way to change tabs), `TabEdges.tsx` (a tab's page following a swipe from the edge, and coming and going when the tab changes; leave the navigator's own animation alone, or pages stay invisible), `tabSwipe.ts` and `useSlide.ts` (the slide, from the swiped side), `DialSwipeFace.tsx` (the dial's two colours on that swipe), `DialFluid.tsx` (the open dial flowing into the open tab's gem, then the one under the thumb) and `DialRings.tsx` (the rings and numbers for what waits),
`tabBadges.ts` and `useTabBadges.ts` (the dial's numbers and dots: each notification counts once, on the tab where it opens, and moves to the gem that holds it), `dialPageGems.tsx` (a screen's own gems round the dial),
`lookupConsent.ts` (asking before an Open Library lookup), `navigationRef.ts` (`goTo` across tabs, and `nested`: every jump into a tab uses one of them, or
the tab's first page is left out and there is no way back),
`PersonAvatar.tsx`, `MyCover.tsx` (the cover of a book on your shelf, with its tabs and notes: use it wherever such a book is shown), `menuTop.tsx` (the picture and line at the top of every menu), `ShareCardView.tsx`, `Celebrations.tsx`, `useBloomSignal.ts` with `BloomBurst.tsx` and `DialBloomFace.tsx` (Bloom earned,
shown on the dial), `SyncLine.tsx` (the sync line, `NearbyFix` and why nobody nearby can be seen), `nearbyGate.ts` (`ensureNearby` before anything that
needs phones nearby: the one dialog for sync not started, Bluetooth off, access off and sync down), `meshErrorText.ts`.

## Rules for screens

- Read stores with selectors; put decisions in `domain/` with tests.
- Styles only from `ui/theme.ts`. Every UI change also updates `docs/DESIGN.md` and the design
  system artifact's screens.
- The dial floats over every screen: end scroll content with `useDialInset()`. Its mist
  clears while a page scrolls: `PageScroll` reports that itself; spread `useMistScroll()` on any
  other vertical scroll view. On the nearby screens (`nearbyScreens.ts`) the mist shows how nearby
  sync is (`useMistTone`): red while sync is off, or Bluetooth is off or not allowed, which never clears, amber
  while sync fails, green for a moment once it is back, and `MistCapsule` above the dial says why and
  opens the fix. A new nearby screen goes in that list.
- A screen's actions are its gems (0.12.0, the user's rule): `useDialPageGems(navigation, gems)`, at
  most four, with an optional `badge` count. No header buttons outside chats. Tests draw them with
  `test-support/pageGems.tsx`. A tab's first screen builds its gems from `tabGems.ts`, whose base
  set the dial's outer ring shows for a tab not opened yet (0.15.0); keep the two in step.
- A screen with gems hands its main scroll view `onScroll={useDialScroll()}` and
  `scrollEventThrottle={32}`, so scrolling down hides its gems and up shows them (2026-12-02); a
  scroll view that already reads its offset calls `useDialScrollAt()` with it.
- A lazily opened tab's stack is not in the navigation state until something navigates inside it.
  The dial finds a tab's gems by `route.state` when there is one, else by the tab
  (`dialTabLayout` on the tab navigator), and asks for `TAB_ROOTS` before running a base gem.
- The outer ring waits for a hold (2026-12-03): `useSubGemDwell.ts` times the thumb on a tab's
  gem (`SUB_GEM_HOLD_MS`), and after the first reveal shows each tab's ring at once until the fan
  closes. A long-press in the tapped-open fan, or a screen reader's action, reveals at once.
  Test dial navigation over real navigators (`NavDialTabs.test.tsx`), not a hand-made state.
- Screen tests live in `__tests__/features/`; they render with mocked navigation props.

0.11.1: `MeProfileIcon.tsx` (Me on the dial as the profile you're on: emoji on its colour, or initials).
