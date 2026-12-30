# src/features/scan

`ScanCamera.tsx` (1.1): the camera every scanner shares. `CameraAccess` asks for access or says why
there is no camera; `ScanCamera` is the picture, with tap to focus, the light and close focus when
`closeUp`; `useScreenCamera` says when a navigation screen's camera may run. A page that opens over
the others passes its own `running`.

`QrScanner.tsx`: the full-screen scanner for QR codes: join a circle, invite someone by their code,
Scan a code. The book scanner is `log/ScanBookScreen.tsx`, with its states in `domain/scanState.ts`
and its mist in `stores/scanMist.ts`.

`qrOutput.ts` picks the platform's code reader: `qrOutput.apple.ts` (Vision Camera's core) or
`qrOutput.zxing.ts` (ZXing, `modules/barcode`). Both hand over every code in a frame; ZXing also says
how sharp and light the frame is.

`../codes/ScanSide.tsx` (0.12.0, Messages route `ScanCode`; since 1.2 one side of `CodesScreen`): one scanner for every code the app makes,
read by `parseAnyCode` (domain/docs). A person's code offers Add friend, Message and Invite to a
circle (any circle you run, by `useCircle.invite(peer, circleId)`); a circle's code asks to join.

**Scan a page** (1.1): `ScanPage.tsx`, mounted once in `MainTabs` over Log reading and the dial, and
opened with `usePageScanner.tsx`, which asks first for a book that is neither owned nor borrowed
(`stores/pageScan.ts` holds the request). `domain/paragraphs.ts` cleans the printed
lines up into paragraphs. `PageText.tsx` is the one field they show in (1.2), with the row over the
keyboard for what is selected; a kept quote's editor uses the field too. `PageDial.tsx` has the dial, with the ring and the roll from `log/DiscRing.tsx`. The photo
goes to the path from `native/pageText.ts`, which deletes it once read; a result that comes after
closing is dropped. Back in its bar leaves it. Simulators have no camera: development builds offer **Sample page**
(`domain/samplePage.ts`).

**Add to your copy** (1.2, F24): for an owned book the photo's bytes stay in memory while its page is on
the screen (`taken` in `ScanPage.tsx`), and are kept only through `PagePhoto.tsx`, where the reader checks
the corners. `PageScanRequest.toCopy` closes the scanner and hands the page back.

**Photograph a book** (1.2, F27): `PhotographBook.tsx`, mounted once in `MainTabs` like Scan a page and
opened with `openBookPhoto.ts` (`photographCover`, `photographCopy`); `stores/bookPhoto.ts` holds the
request. `CornerStage.tsx` draws the corner page on one Skia canvas; where things are and what a
finger takes hold of is `domain/cornerStage.ts`. `domain/bookCorners.ts` has the frame, the corner
finder and the straightening, and `ui/bookPhoto.ts` runs them on the photo. This Mac's disk ignores
capitals: never name two files here alike but for one.

**A front cover's words** (2026-12-30): `coverText.ts` writes a straightened cover to the page reader's folder and reads it, for
`log/CoverCheck.tsx`, when Open Library doesn't know a barcode.
