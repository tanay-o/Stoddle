// SPDX-License-Identifier: AGPL-3.0-or-later
module.exports = {
  preset: '@react-native/jest-preset',
  // Reanimated 4 and worklets ship JS builds for Jest; their resolver picks those over the native ones.
  resolver: 'react-native-reanimated/jest/resolver',
  // Worktrees of parallel sessions live under .claude/ and the private marketing kit holds
  // reference copies of app code; neither is this checkout's tests.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/.claude/', '<rootDir>/marketing/'],
  modulePathIgnorePatterns: ['<rootDir>/.claude/', '<rootDir>/marketing/'],
  setupFiles: ['<rootDir>/test-support/jestSetup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native[^/]*|@react-native(-community)?|@react-navigation)/)',
  ],
};
