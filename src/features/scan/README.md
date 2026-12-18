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

`ScanCodeScreen.tsx` (0.12.0, People route `ScanCode`): one scanner for every code the app makes,
read by `parseAnyCode` (domain/docs). A person's code offers Add friend, Message and Invite to a
circle (any circle you run, by `useCircle.invite(peer, circleId)`); a circle's code asks to join.
