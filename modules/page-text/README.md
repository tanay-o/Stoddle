# modules/page-text

Reads the text of a photographed page on the phone, then deletes the photo. Used only through
`src/native/pageText.ts`. Nothing is sent, on either platform.

- `prepare()` empties the module's folder in the app's caches and gives the path for one photo.
- `read(path)` gives the page's lines, each with its text, place, lean and confidence. The photo is
  deleted when it ends, also when it fails. The order is sorted out in `domain/pageText.ts`.
- A page photographed sideways or upside down is turned before it is read, whatever the photo says.

**iPhone:** Apple's Vision (`ios/RCPageReader.m`). It asks for Hindi first, as Devanagari is misread
otherwise, then reads a page with no Devanagari again in English alone, which is more accurate. It
also gives the gaps between words, as it can read two pages' lines as one. The first read after an
install can take half a minute, so `prepare()` warms it up.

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
which can differ from an iPhone's. Both follow the photo's pixels, so a JPEG with its turn only in
its tags is read as if it were sideways.
