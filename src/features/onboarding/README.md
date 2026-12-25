# src/features/onboarding

First launch (`0.10.0`): `WelcomeScreen.tsx` (takes the launch logo over), then the six-step (seven until 0.11.1)
profile builder (`NameScreen.tsx`, `LookScreen.tsx`, `GenresScreen.tsx`, `ReadStyleScreen.tsx`,
`InterestsScreen.tsx`, `ShareScreen.tsx`; the favourites step went in 0.11.1), with `ThemeScreen.tsx` after the look
(the same `../../ui/ThemePicker.tsx` as Settings → Appearance, so seven steps), `InternetScreen.tsx` (1.2), `PermissionsScreen.tsx` (with Show my name to people nearby), `PicksScreen.tsx` (the Stoddle picks, 1.2: `DoneScreen` adds them), and
`DoneScreen.tsx`, built on `StepLayout.tsx`, `OnboardingLayout.tsx`, `ProgressLine.tsx`, and
`ChipGrid.tsx`. `OnboardingLayout` draws Back when given `onBack`: every page but Welcome and Done. `LanguagePicker.tsx` (languages with the rest behind an arrow) is shared with
`../me/ProfileEditScreen.tsx`. Refused Bluetooth no longer blocks the app: `PermissionsScreen.tsx` says so once and goes on (sync comes up later, see `stores/syncHealth.ts`), and `OnboardingNavigator.tsx`
wires the stack. Reset this phone returns here (identity phase `onboarding`), and stores reset
themselves on it.

`GoalsScreen.tsx` (1.2, after Interests) shows the reading goals' questions from `../goals/GoalsFlow.tsx`; `DoneScreen.tsx` saves them.

`RestoreScreen.tsx` (Welcome → Restore from an export) brings back profiles and books from a Stoddle export
with `../log/RestorePreview.tsx`, then skips the profile builder: Theme, Internet, Permissions, Done, finishing on the
restored main profile.
