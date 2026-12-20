# modules/page-text

Reads the text of a photographed page on the phone, then deletes the photo. Used only through
`src/native/pageText.ts`. Nothing is sent, on either platform.

- `prepare()` empties the module's folder in the app's caches and gives the path for one photo.
- `read(path)` gives the page's lines, each with its text, place and confidence. The photo is deleted
  when it ends, also when it fails. The order is sorted out in `domain/pageText.ts`.

**iPhone:** Apple's Vision (`ios/RCPageReader.m`).

**Android:** two PaddleOCR models on ONNX Runtime (`PageReader.kt`), bundled, never downloaded. From
PaddlePaddle's own pages on Hugging Face, Apache-2.0:

| File in `assets/page-text` | Model |
| --- | --- |
| `find.onnx` | `PaddlePaddle/PP-OCRv6_tiny_det_onnx`: finds the lines |
| `read.onnx` | `PaddlePaddle/devanagari_PP-OCRv5_mobile_rec_onnx`: reads Latin letters and Devanagari |
| `characters.txt` | The reader's characters, from its `inference.yml` |

**Don't update ONNX Runtime without checking it.** By 1.32 its Android package sends telemetry to
Microsoft. 1.23.2 can't. The build stops if the sender is in the app.

## Checking it

The tests read made-up pages with the real models, on a computer. They need Java 17:

    cd android && ./gradlew :stoddle-page-text:testDebugUnitTest

To compare photos of real pages (JPEG), from the repo root:

    (cd android && STODDLE_PAGES=<folder> ./gradlew :stoddle-page-text:testDebugUnitTest --rerun-tasks)
    clang -fobjc-arc -framework Foundation -framework Vision -framework ImageIO -framework CoreGraphics \
      modules/page-text/scripts/read-pages.m modules/page-text/ios/RCPageReader.m -o <file>
    <file> <photos>

The first writes `<photo>.android.txt` beside each photo. The second prints what a Mac's Vision reads,
which can differ from an iPhone's. Turn photos upright first: the Android test doesn't turn them.
