// SPDX-License-Identifier: AGPL-3.0-or-later
import { trigger } from 'react-native-haptic-feedback';

import { haptics, setHapticsEnabled } from '../../src/ui/haptics';

beforeEach(() => {
  jest.mocked(trigger).mockClear();
  setHapticsEnabled(true);
});

test('a book reaching the middle of a shelf plays a firm tap, not the dial tick', () => {
  haptics.shelf();
  expect(trigger).toHaveBeenCalledWith('impactMedium', expect.anything());
  expect(trigger).not.toHaveBeenCalledWith('selection', expect.anything());
});

test('the shelf plays nothing with the Haptics switch off', () => {
  setHapticsEnabled(false);
  haptics.shelf();
  expect(trigger).not.toHaveBeenCalled();
});

test('Bloom earned is a light tap and "not enough" a short no, both off with the switch', () => {
  haptics.bloomEarned();
  expect(trigger).toHaveBeenCalledWith('impactLight', expect.anything());
  haptics.notEnough();
  expect(trigger).toHaveBeenCalledWith('notificationError', expect.anything());
  jest.mocked(trigger).mockClear();
  setHapticsEnabled(false);
  haptics.bloomEarned();
  haptics.notEnough();
  expect(trigger).not.toHaveBeenCalled();
});
