// SPDX-License-Identifier: AGPL-3.0-or-later
module.exports = {
  dependencies: {
    // Local: the phone's dictionary and an in-app browser page (0.13.0).
    'stoddle-dictionary': {
      root: `${__dirname}/modules/dictionary`,
      platforms: {
        android: {
          sourceDir: `${__dirname}/modules/dictionary/android`,
          packageImportPath:
            'import com.dankat.stoddle.dictionary.DictionaryPackage;',
          packageInstance: 'new DictionaryPackage()',
        },
      },
    },
    // Local: reads QR codes and book barcodes with ZXing on Android (1.1). iPhone has its own reader.
    'stoddle-barcode': {
      root: `${__dirname}/modules/barcode`,
      platforms: {
        ios: null,
        android: {
          sourceDir: `${__dirname}/modules/barcode/android`,
          packageImportPath:
            'import com.margelo.nitro.stoddle.barcode.BarcodePackage;',
          packageInstance: 'new BarcodePackage()',
        },
      },
    },
    // Local: reads a photographed page on the phone (1.1): Apple's Vision, or PaddleOCR on Android.
    'stoddle-page-text': {
      root: `${__dirname}/modules/page-text`,
      platforms: {
        android: {
          sourceDir: `${__dirname}/modules/page-text/android`,
          packageImportPath:
            'import com.dankat.stoddle.pagetext.PageTextPackage;',
          packageInstance: 'new PageTextPackage()',
        },
      },
    },
    // Local: the text of a copy's own page, with highlights and the app's menu items (1.2).
    'stoddle-page-field': {
      root: `${__dirname}/modules/page-field`,
      platforms: {
        android: {
          sourceDir: `${__dirname}/modules/page-field/android`,
          packageImportPath:
            'import com.dankat.stoddle.pagefield.PageFieldPackage;',
          packageInstance: 'new PageFieldPackage()',
        },
      },
    },
  },
};
