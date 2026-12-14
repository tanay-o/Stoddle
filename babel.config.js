// SPDX-License-Identifier: AGPL-3.0-or-later
module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Reanimated 4 (used by react-native-keyboard-controller) needs this, and it must stay last.
  plugins: ['react-native-worklets/plugin'],
};
