# modules/barcode

Reads QR codes and book barcodes (EAN-13) on Android: a Vision Camera output with ZXing inside, used
only through `src/features/scan/qrOutput.ts`. iPhone has its own reader, so nothing here is linked on iOS.

- `src/CodeReaderFactory.nitro.ts` is the interface. After changing it, run `npx nitrogen@0.37.2`
  here and commit `nitrogen/generated`.
- `HybridCodeOutput.kt` reads every code in each frame. It also says how sharp and light the frame
  is (`FrameQuality.kt`), for the book scanner's hints. Frames stay in memory and are never kept.
- Parts are adapted from Vision Camera's ML Kit package (MIT, `LICENSE-vision-camera.txt`).
- Never use ML Kit here: it sends usage metrics to Google (`docs/DEVIATIONS.md`).
