// SPDX-License-Identifier: AGPL-3.0-or-later
module.exports = {
  root: true,
  extends: '@react-native',
  // The private marketing kit holds reference copies of app code, not app code.
  ignorePatterns: ['marketing/', '.claude/'],
};
