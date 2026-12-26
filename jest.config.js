// SPDX-License-Identifier: AGPL-3.0-or-later
module.exports = {
  preset: '@react-native/jest-preset',
  // Reanimated 4 and worklets ship JS builds for Jest; their resolver picks those over the native ones.
  resolver: 'react-native-reanimated/jest/resolver',
  // Worktrees of parallel sessions live under .claude/ and the private marketing kit holds
  // reference copies of app code; neither is this checkout's tests.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/.claude/',
    '<rootDir>/marketing/',
  ],
  modulePathIgnorePatterns: ['<rootDir>/.claude/', '<rootDir>/marketing/'],
  // The preset handles pictures and sounds as files, but not fonts, which the 3D copy's pages load.
  transform: {
    '^.+\\.ttf$': require.resolve(
      '@react-native/jest-preset/jest/assetFileTransformer.js',
    ),
  },
  setupFiles: [
    '<rootDir>/test-support/jestSetup.js',
    // Pages are tested one at a time, without App's GestureHandlerRootView round them.
    'react-native-gesture-handler/jest-setup/disableRootViewCheck.js',
  ],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native[^/]*|@react-native(-community)?|@react-navigation)/)',
  ],
};
