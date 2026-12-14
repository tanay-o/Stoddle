// SPDX-License-Identifier: AGPL-3.0-or-later
import { PUSH_OPTIONS, TAB_FADE } from '../../src/ui/navigation';

test('pushed screens slide from the right with the back swipe on both platforms', () => {
  expect(PUSH_OPTIONS).toEqual({
    animation: 'slide_from_right',
    gestureEnabled: true,
    fullScreenGestureEnabled: true,
  });
});

test('changing tabs is a quick cross-fade on the kit', () => {
  expect(TAB_FADE.animation).toBe('fade');
  expect(TAB_FADE.transitionSpec).toEqual({
    animation: 'timing',
    config: expect.objectContaining({ duration: 250 }),
  });
});
