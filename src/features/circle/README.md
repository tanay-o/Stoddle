# src/features/circle

One circle: `CircleChatScreen.tsx` (its home, as a group chat: the books, the chosen book's progress, and its chat or the circle's own via `chat/ChatThread`),
`CircleScreen.tsx` (info + `Shown as` profile picker when > 1 profile), `MembersScreen.tsx`, `InviteScreen.tsx`, `CircleCodeScreen.tsx` (its QR),
`AddCircleBookScreen.tsx` (admins), `Leaderboard.tsx`, `ReadersRow.tsx`. State is in
`stores/circle.ts` and `stores/circles.ts`; routes are in `circles/CirclesNavigator.tsx`.

0.11.0: `BackgroundPicker.tsx` (None, then the bundled paintings; numbers and credits in
`domain/circleBackground.ts`, pictures in `ui/circleBackgrounds.ts`, files in `assets/circles/`).
Only an admin sets it (`useCircle.setBackground`); only its number travels. `CircleScreen` also lists
what members shared about the chosen book (`useCircle.shared`, kept by `data/circleShared.ts`). A
circle may have no book (chat only): code must not assume `books[0]`.

0.11.1: `PaintingPlacer.tsx` (under the picker when a painting is chosen: previews of Reading now, the
card and the chat header; drag to place, Centre to reset; `useCircle.setBackgroundPlace`, rules in
`domain/paintingPlace.ts`). Every view draws the painting with `ui/PaintingBackdrop.tsx`.

1.1: `shelfBook.tsx` has the From your shelf group both circle forms show, and `useShelfMatch`, which finds
your copy of a circle's book and asks when it isn't sure or would re-read a finished one.
`PickShelfBookScreen.tsx` picks the book and returns its id to the form as `shelfBookId`.
- `sharePhotos.tsx` and `CircleCopyScreen.tsx` (2026-12-30): the question to an admin who photographed the book, and that copy in 3D for the members.
- `SuggestedBooks.tsx` and `SuggestedLook.tsx` (F18): the books members suggest, on the circle's page, and the book in 3D on the form. `AddCircleBookScreen.tsx` is that form, and an admin's **Change first**.
