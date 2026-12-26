# src/ui

Shared components and the design tokens. Screens in `features/` build from these.

## The theme (`theme.ts`)

Every colour, radius, spacing, size, text style and gradient comes from here; never a literal in a
screen. Use `makeStyles((colors, type, fonts) => ({ … }))` for styles that follow light/dark and the
accent, and `useColors()` in components. Five themes (`themes`) lay their colours over the base palette; each theme has its own accent (Old book’s is buckram) and none is picked. Tokens are explained in `docs/DESIGN.md` ("Look and feel").
`gradients` (0.10.0) holds the foil, the Bloom sky (`BloomSky.tsx`) and the reflection stops, so they can be tuned.

Text is Montserrat, apart from `type.display`, `headline1`, `headline2`, `ceremony` and `ceremonySmall` (Philosopher), kept for ceremonial
titles only. `scripts/make-fonts.py` makes the font files from the published ones.

`TopFade.tsx` is the one faint veil behind the status bar, drawn once in `App.tsx`; headers are see-through (see "Header: no bar" in `docs/DEVIATIONS.md`).

`BackButton.tsx` is the way back a page draws itself, where there is no stack header: `BackButton`, and `BackBar` with its bar.

`EdgeSwipe.tsx` is the swipe in from the screen's edge (1.2). Wrap a page that draws its own Back in `EdgeBack`, with the same `onBack`; stack pages have the native swipe. The page on top takes the edges from the one under it. A page's own sideways gesture must wait for the edges: `requireToFail: useWaitForEdges()`, or `edgeRefs` with `Gesture.Pan()`.

`WaitingRing.tsx` is the ring round someone's picture (F28), a colour for each kind of thing waiting (`waitingColours`), and `AnswerSwipe.tsx` a card answered with a swipe.

## Motion and feel

- `motion.ts`: durations, easings and springs (`motionTiming`, `spring.glide`); respect
  `useReducedMotion()` everywhere (a plain fade).
- `haptics.ts`: the app's haptic vocabulary (`tick`, `shelf`, `choose`, `celebrate`, `unlocked`, …).
  Use a named haptic; add one here if none fits.
- `Confetti.tsx`, `Stamp.tsx`, `LaunchReveal.tsx` (the launch layer and its handoff context).

## Components

Book covers (`BookCover`, `BindingFill`, `CoverGlow`, `Foil`), people (`Avatar`), lists and forms
(`Group`/`Row`, `FormRows`, `SegmentedControl`, `Chips`, `WheelPicker`, `StarRating`),
prompts and sheets (`ActionSheet`, a menu when it has a `top`, `StageBar` (named stages on a bar), `GrowSheet`, `TextPrompt`, `NumberPrompt`), `NumberWheel` (a number dragged up or down, a tick each), `CentreWipe` (shows its children in a circle growing from a point), `DiscWipe` (the same for a round button's face, only scaled, so it stays smooth), and the rest:
`Button`, `Badge`, `EmptyState`, `Skeleton`, `ProgressBar`, `Marquee`, `DateTile`, `BarChart` (minutes as bars) and `WeeklyChart` on it,
`StatusLine`, `icons.tsx` (24-box stroke icons; add new ones with `Icon`), `TabIcons.tsx`,
`measure.ts`, `dialInset.ts` (space for the floating dial), `DialMist.tsx` (the mist behind it, a Skia shader in `mistShader.ts` coloured by its `tone`, with an optional capsule above the dial) with `mistScroll.ts`, `WaveMist.tsx` (the same mist over a whole page, 1.1), `navigation.ts`, `format.ts`,
`PageScroll.tsx` (use it, not `ScrollView`, on a screen under a see-through header: Android needs the room added).

Tests are in `__tests__/ui/`.

Alerts and confirmations (`docs/DESIGN.md`, "Alerts, sheets and errors"): `useConfirm.tsx` asks
from the bottom sheet before something the reader just tapped; `alerts.ts` orders the buttons of a
three-button system alert for each phone.

1.0.0: `OfflineProtocolBadge.tsx`, "Built with Offline Protocol" with their mark drawn in `faded`, at the very
bottom of Messages, Circles and About, as `LICENSE-EXCEPTION` asks; keep it on every screen that has it.

0.11.0: `IconButton.tsx` (round icon-only button with a caption), `OwnedBadge.tsx`,
`circleBackgrounds.ts` (the paintings' pictures by number). `BookCover` takes `shadow={false}` for a
cover that moves; `WheelPicker` is a sideways wheel of five slots, faded on the UI thread.

0.11.1: `PaintingBackdrop.tsx` (a circle's painting placed on its focus; `foot` adds the paper wash behind Reading now and cuts the painting along the shelf's bend, 1.2), `circleBackgrounds.backgroundSize`, `theme.painting`.

1.2: `Book3D.tsx` draws your copy as a worn book that turns (F27). Its shape is `domain/book3d.ts` and
its pictures are painted once by `bookSkin.ts`. There is no depth buffer: `drawOrder` and `facing`
decide what hides what. The page block has faces as well as edges and bends with its covers, so no angle looks
into it; the "never hollow" tests check every 5°. In a file of worklets, helpers come before their callers.

1.2: `painted.ts` paints and reads pictures in memory with Skia, for `bookSkin.ts` and `bookPhoto.ts`
(a photo of a book: opened, searched for its corners, straightened). Read pixels with `pixelsOf`:
Skia's own default is blue first on iPhone.
`bookMesh.ts` holds and draws a 3D book's parts for `Book3D.tsx` and `features/log/InsideCopy.tsx`, always
with the shape they were made for. `bookPages.ts` paints the pages inside, in the
fonts `pageTypefaces.ts` reads from their files.

1.2: `stationeryScene.ts` draws the packages in the stationery store and what comes out of them, and
`drawStationery` paints one flat on a page. Its pictures are painted once (`stationerySkin.ts`), its shaders
are in `stationeryMaterials.ts` (read the picture before any early return, or edges get dots), and its
printed words are outlines made by `scripts/make-stationery-lettering.py`. `__tests__/ui/stationeryScene.test.ts`
really draws them, with Skia's web version. Shapes and places are `domain/solids.ts` and `stationeryStore.ts`.
