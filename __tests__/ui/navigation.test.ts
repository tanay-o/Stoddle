// SPDX-License-Identifier: AGPL-3.0-or-later
import { PUSH_OPTIONS } from '../../src/ui/navigation';

test('pushed screens slide from the right with the back swipe on both platforms', () => {
  expect(PUSH_OPTIONS).toEqual({
    animation: 'slide_from_right',
    gestureEnabled: true,
    fullScreenGestureEnabled: true,
  });
});
