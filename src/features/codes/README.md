# src/features/codes

My code and Scan (1.2), two sides of `CodesScreen.tsx` with `CodeSwitch.tsx` between them. Me opens it on your code (route
`MyCode`), Messages on the camera (route `ScanCode`).

- `MineSide.tsx`: your picture, name, handle and code on one card. The address isn't shown, only copied.
- `ScanSide.tsx`: the camera (`../scan/QrScanner.tsx`), and what a person's or a circle's code offers. It is mounted only while
  its side shows, so no camera runs behind your code.

A circle's own code is `../circle/CircleCodeScreen.tsx`.
