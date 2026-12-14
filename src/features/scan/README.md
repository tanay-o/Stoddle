# src/features/scan

`QrScanner.tsx`: the camera scanner (Vision Camera), used to join a circle, invite someone by their code, and scan a book's ISBN.
`qrOutput.apple.ts` / `qrOutput.mlkit.ts` pick the platform's code reader; `qrOutput.ts` is the
shared type.

`ScanCodeScreen.tsx` (0.12.0, People route `ScanCode`): one scanner for every code the app makes,
read by `parseAnyCode` (domain/docs). A person's code offers Add friend, Message and Invite to a
circle (any circle you run, by `useCircle.invite(peer, circleId)`); a circle's code asks to join.
