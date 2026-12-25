# Credits

## Circle backgrounds

The paintings in `assets/circles/` are public-domain works from The Met, resized for the app. Numbers match `src/domain/circleBackground.ts` and never change.

| # | Painting | Artist | Date |
|---|---|---|---|
| 1 | Two Men Contemplating the Moon | Caspar David Friedrich | ca. 1825–30 |
| 2 | Approaching Thunder Storm | Martin Johnson Heade | 1859 |
| 3 | Wheat Fields | Jacob van Ruisdael | ca. 1670 |
| 4 | Delaware Water Gap | George Inness | 1861 |
| 5 | The Parthenon | Frederic Edwin Church | 1871 |
| 6 | At the Seaside | William Merritt Chase | ca. 1892 |
| 7 | Piazza San Marco | Canaletto | late 1720s |
| 8 | The Rocky Mountains, Lander's Peak | Albert Bierstadt | 1863 |

All eight images come from The Metropolitan Museum of Art's Open Access collection, which releases images of public-domain works under Creative Commons Zero (CC0).

## Code reading on Android

- [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp), Apache License 2.0, reads QR codes and book barcodes.
- The camera part of `modules/barcode` is adapted from [Vision Camera](https://github.com/margelo/react-native-vision-camera)'s barcode scanner, MIT Licence (`modules/barcode/LICENSE-vision-camera.txt`).

## Page reading on Android

- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), Apache License 2.0: the models `PP-OCRv6_tiny_det` and `devanagari_PP-OCRv5_mobile_rec`, unmodified, find and read the lines of a page.
- [ONNX Runtime](https://github.com/microsoft/onnxruntime) 1.23.2, MIT Licence, runs them.

## Fonts

All are under the SIL Open Font Licence 1.1; the licences sit beside the files in `assets/fonts/`.

- **Montserrat**, by The Montserrat.Git Project Authors (https://github.com/JulietaUla/Montserrat.git), cut into three static files for the app by `scripts/make-fonts.py`.
- **Philosopher**, by The Philosopher Project Authors (https://github.com/alexeiva/philosopher), unmodified.
- **Shrikhand**, by Jonny Pinhorn (https://github.com/jonpinhorn/shrikhand), unmodified, for the year and the numbers of the reading goals.
