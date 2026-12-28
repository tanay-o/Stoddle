// SPDX-License-Identifier: AGPL-3.0-or-later
import { trigger, triggerPattern } from 'react-native-haptic-feedback';

import { haptics, setHapticsEnabled } from '../../src/ui/haptics';

beforeEach(() => {
  jest.mocked(trigger).mockClear();
  jest.mocked(triggerPattern).mockClear();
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

test('going on in setup is firmer than going back, and a choice firmer than both', () => {
  haptics.step();
  haptics.stepBack();
  haptics.choose();
  expect(jest.mocked(trigger).mock.calls.map(call => call[0])).toEqual([
    'impactLight',
    'soft',
    'impactMedium',
  ]);
});

test('something from a friend is a double tap; it, a landing and a move are off with the switch', () => {
  haptics.arrived();
  expect(jest.mocked(triggerPattern).mock.calls[0][0]).toHaveLength(2);
  haptics.landed();
  haptics.moved();
  expect(trigger).toHaveBeenCalledTimes(2);
  jest.mocked(trigger).mockClear();
  jest.mocked(triggerPattern).mockClear();
  setHapticsEnabled(false);
  haptics.arrived();
  haptics.landed();
  haptics.moved();
  haptics.step();
  haptics.stepBack();
  expect(trigger).not.toHaveBeenCalled();
  expect(triggerPattern).not.toHaveBeenCalled();
});
