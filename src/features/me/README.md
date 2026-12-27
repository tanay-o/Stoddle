# src/features/me

The Me tab.

- `MeScreen.tsx`: your profile page (0.10.0, laid out again in 1.1): your picture with the edit button
  (`ProfilesSheet.tsx`: your default profile, What others see, Friends) and the QR badge, your name
  edited in place (`changeMyName`), About, the Bloom chip; three numbers from `domain/meStats.ts`;
  `ReadingCalendar.tsx` (from `domain/readingCalendar.ts`); **View more stats**, which opens
  `ReadingStats.tsx` in place (this year and overall, then Rhythm and Depth from
  `domain/readingStats.ts`); `CurrentReads.tsx`; the shelf wheel (`ListWheel.tsx`) of piles and lists,
  which open in Log's `Pile` screen; your reading in your circle; an optional profile suggestion
  (`useProfileSuggestion.ts`); favourites.
- `SettingsScreen.tsx` (route `Settings`, 2026-12-01, laid out like iPhone Settings): search
  (`domain/settingsSearch.ts`: add every new setting there), the profile card, six categories, the
  demo and Debug. Each category is its own page in a `SettingsPage` frame: `ProfileSettingsScreen`,
  `NotificationSettingsScreen` (saved choices; nothing sends yet), `AppearanceScreen` (with `Dial`),
  `FeedbackScreen` (haptics), `GeneralScreen` (`AboutAppScreen`, `StorageScreen`, `SendFeedbackScreen`,
  `OpeningTabScreen`, `ResetScreen`), `ReadingSettingsScreen` (the goals via `useGoalsPage`, `Import`, `Export`, `CoversScreen` as route
  `Covers`: counts, Find missing covers, 2026-12-05 (Bring back removed covers went 2026-12-16); since 2026-12-15
  every book counts, picks too, and each binding is listed with why, opening the book on tap) and
  `PrivacyScreen` (`BlockedScreen`), and `PermissionsScreen` (route `Permissions`, "Permissions & Sync":
  sync, Bluetooth, every access with its fix, the connection, Restart Sync; Privacy links to it too). A
  red row tops Settings while sync has a problem. A new setting that Reset settings should
  restore goes in `stores/resetSettings.ts`.
- `SendFeedbackScreen.tsx` and `CrashReportScreen.tsx` (1.1, spec F17): both open a draft through
  `openMail.ts`, and send nothing. The crash report opens only from `../CrashAsk.tsx`.
- `ExportScreen.tsx` (route `Export`, 0.16.0):
  format, profiles, what's in it, Export.
- Their screens: `WhatOthersSeeScreen.tsx` (`Share`), `ProfilesScreen.tsx`, `ProfileEditScreen.tsx`,
  `FriendsScreen.tsx`, `AddFriendSheet.tsx`, `FriendRequestSheet.tsx` (both from `friendParts.tsx`), `ReviewScreen.tsx`, `PictureScreen.tsx`
  (emoji and colour, no photos since 1.1; the emoji grid is `../EmojiPicker.tsx`, shared with `ProfileEditScreen` and onboarding), `NameEditScreen.tsx`, `AboutEditScreen.tsx`, your code (`../codes/`, route `MyCode`),
  `DialScreen.tsx`, `DebugScreen.tsx`
  (dev builds only).
  The first profile is the main one (can't be deleted); `ProfileEditScreen`'s **Make main
  profile** calls `useProfiles.setMain`.
- `BloomScreen.tsx` (route `Bloom`) and `bloom/BloomListScreen.tsx` (route `BloomList`: history or
  ways to earn), over `ui/BloomSky.tsx`. `bloom/` holds the bubbles (`BloomBubble.tsx`,
  `BalanceBubble.tsx`, `HistoryLine.tsx`), `BloomPage.tsx` (padding under the see-through header and
  over the dial), `words.ts` (ways to earn and what each ledger row says) and `bloomOptions.ts`
  (routes and headers). Both routes are in the Me stack and in Log's, so back returns to where you
  came from.

Routes are typed in `MeNavigator.tsx` (`MeParams`).

0.11.0: `OpenShelf.tsx` (a wheel stop opened in place as a sideways row; open shelves stack in
`MeScreen`'s `openShelves`), `FavouritesBox.tsx` (the profile's three favourites, edited in a sheet;
rules in `domain/favourites.ts`; it replaced Top rated).

0.11.1: opening a wheel stop measures its fan (`ListWheel` → `onOpen(key, from)`); `OpenShelf` starts
its first three covers in the fan's poses (`domain/shelfFan.ts`) and spreads them into the row while
the name and other books fade in; open shelves sit above the wheel, which keeps only the shelves not opened,
and everything below slides (`LinearTransition`).
