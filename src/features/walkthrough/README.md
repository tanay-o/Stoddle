# src/features/walkthrough

The walkthroughs (spec F10).
What they say and when each is due lives in `src/domain/walkthroughs.ts`; what's seen and the one
showing now in `src/stores/walkthroughs.ts`.

- `targets.tsx`: where each target is. A screen marks a view with `useWalkthroughTarget(id)` and
  spreads its `ref` and `onLayout` onto it. The dial reports its own rectangles with
  `useRegisterWalkthroughRect` and lends its fan with `useRegisterWalkthroughFan`. Target ids are
  the ones the steps in `src/domain/walkthroughs.ts` name.
- `WalkthroughOverlay.tsx`: mounted once over the dial in `MainTabs`. It dims with the theme's
  `dim`, cuts a hole round the step's targets with an SVG mask, and puts the card right next to
  the hole, with a small tail pointing at it. Every action on the card is a compact `Button`, the
  two side by side and the same width. A target that isn't there within `TARGET_WAIT_MS` drops an optional step,
  or centres the card with no hole. The fan step uses the dial's own dim.
- `cardPlace.ts`: where the card goes, as pure sums: below the hole while a card fits there,
  else on the roomier side, and centred on the screen when neither side fits one (a target that
  fills the screen, like empty Events, once left the card off screen and froze the app); centred on the hole, kept in the gutters, the tail clamped off the
  card's corners.
- `useWalkthroughVisit.ts`: a screen calls it to say it's focused; it waits while the keyboard is
  up or Log reading is open.

Rules: one walkthrough at a time, never over the keyboard, none in a chat's message field, no Bloom.
