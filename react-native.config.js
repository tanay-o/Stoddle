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
    // Android only. Its Google ML Kit dependency excludes Apple Silicon simulators.
    'react-native-vision-camera-barcode-scanner': { platforms: { ios: null } },
  },
};
