// SPDX-License-Identifier: AGPL-3.0-or-later
/* eslint-env jest */
import { act } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

/**
 * Swipes in from the left edge of the page with this `testID` (1.2, F19), far enough to count. With
 * fake timers it runs what the swipe asks for too.
 */
export const swipeBack = async (page: string) => {
  await act(async () =>
    fireGestureHandler(getByGestureTestId(`${page}-left`), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: 10 },
      { state: State.END, translationX: 400, velocityX: 0 },
    ]),
  );
  if ('clock' in setTimeout)
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
};
