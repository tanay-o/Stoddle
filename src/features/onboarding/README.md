# src/features/onboarding

Setup (redone in 1.2). `../../domain/setupFlow.ts` says which pages each reader sees; `useSetupNext.ts` goes from one to the
next. What was answered is kept in `../../stores/onboardingDraft.ts` and saved only on the last page (`finishSetup.ts`).

- `SetupPage.tsx` is the layout of every page after Welcome, `SetupSteps.tsx` its row of round icons.
- `WelcomeScreen.tsx` takes the launch logo over, on `OnboardingLayout.tsx`.
- `BringScreen.tsx` brings books in with `../log/pickBooks.ts` (shared with Import your books); `SetupPaste.tsx` wraps Paste a
  list; `BringBackScreen.tsx` is the first page after Start over; `useBringBack.ts` restores an export.
- The picture is `LookScreen.tsx` (text or emoji), `LookPickScreen.tsx` (which) and `LookColourScreen.tsx` with `ColourRing.tsx`
  (`../../domain/colourRing.ts` has its angles). Own letters are `../../domain/letters.ts`.
- `NameScreen.tsx`, `ThemeScreen.tsx`, `GenresScreen.tsx`, `ReadStyleScreen.tsx`, `LanguagesScreen.tsx`,
  `InterestsScreen.tsx`, `InternetScreen.tsx`, `NearbyScreen.tsx`, `ShareScreen.tsx` (what goes on the reader's card),
  `PicksScreen.tsx`. Pages that belong together share a round icon (`stepOf`). `ChipGrid.tsx` and `LanguagePicker.tsx` are also used by Edit profile.
- `FirstBookScreen.tsx`: scan, type, then the book (`FlyingBook.tsx`) and its photos. **Only one camera may be alive, and no 3D
  book under it:** both phones have crashed there. `OnboardingNavigator.tsx` mounts `PhotographBookHost`, as `MainTabs` does; the
  two are never mounted together.
- `ClosingScreen.tsx` saves, then shows `../log/ImportingPage.tsx`. `Ending.tsx` plays over the whole app from `App.tsx`
  (`../../stores/ending.ts`) and enters it while it covers everything.
- `InvitationHost.tsx` (in `MainTabs`) offers setup to a phone that has the app already, with `StartOverPage.tsx`.
  `../../stores/setupAgain.ts` remembers the answer.

Refused Bluetooth never blocks: `NearbyScreen` says so once and goes on. Reset this phone returns here (identity phase
`onboarding`).
