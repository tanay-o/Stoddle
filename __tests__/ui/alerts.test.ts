// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';

import { stackedButtons } from '../../src/ui/alerts';

const primary = { text: 'Allow once' };
const secondary = { text: 'Always allow' };
const cancel = { text: "Don't allow", style: 'cancel' as const };

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});

test('on iPhone the buttons stack in reading order, backing out last', () => {
  Platform.OS = 'ios';
  expect(stackedButtons(primary, secondary, cancel).map(b => b.text)).toEqual([
    'Allow once',
    'Always allow',
    "Don't allow",
  ]);
});

test('on Android the main action takes the last, positive place', () => {
  // React Native reads three buttons as neutral, negative, positive.
  Platform.OS = 'android';
  expect(stackedButtons(primary, secondary, cancel).map(b => b.text)).toEqual([
    'Always allow',
    "Don't allow",
    'Allow once',
  ]);
});
