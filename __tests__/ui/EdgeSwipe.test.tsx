// SPDX-License-Identifier: AGPL-3.0-or-later
/** The swipe in from the left edge that goes back (1.2, F19). */
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import { EdgeBack, useWaitForEdges } from '../../src/ui/EdgeSwipe';

const swipe = (end: State = State.END, moved = 400) =>
  act(async () =>
    fireGestureHandler(getByGestureTestId('page-left'), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: 10 },
      { state: end, translationX: moved, velocityX: 0 },
    ]),
  );

test('it does what the page’s Back does', async () => {
  const back = jest.fn();
  await render(
    <EdgeBack onBack={back} testID="page">
      <Text>page</Text>
    </EdgeBack>,
  );
  expect(screen.getByTestId('page')).toBeTruthy();
  await swipe();
  expect(back).toHaveBeenCalledTimes(1);
});

test('it uses the latest Back', async () => {
  const [old, now] = [jest.fn(), jest.fn()];
  const { rerender } = await render(<EdgeBack testID="page" onBack={old} />);
  await rerender(<EdgeBack testID="page" onBack={now} />);
  await swipe();
  expect(old).not.toHaveBeenCalled();
  expect(now).toHaveBeenCalledTimes(1);
});

test('not when it is called off, or taken by the system', async () => {
  const back = jest.fn();
  await render(<EdgeBack testID="page" onBack={back} />);
  await swipe(State.END, 20);
  await swipe(State.CANCELLED);
  expect(back).not.toHaveBeenCalled();
});

test('not while Back is off', async () => {
  const back = jest.fn();
  await render(<EdgeBack testID="page" onBack={back} disabled />);
  await swipe();
  expect(back).not.toHaveBeenCalled();
});

test('a page over another takes the edges, and gives them back when it goes', async () => {
  const [under, over] = [jest.fn(), jest.fn()];
  let gestures: ReturnType<typeof useWaitForEdges> = [];
  function Under() {
    gestures = useWaitForEdges();
    return null;
  }
  const page = (open: boolean) => (
    <EdgeBack testID="page" onBack={under}>
      <Under />
      {open ? <EdgeBack testID="page" onBack={over} /> : null}
    </EdgeBack>
  );
  const fire = () =>
    act(async () =>
      fireGestureHandler(gestures[0], [
        { state: State.BEGAN },
        { state: State.ACTIVE, translationX: 10 },
        { state: State.END, translationX: 400 },
      ]),
    );
  const { rerender } = await render(page(true));
  await fire();
  expect(under).not.toHaveBeenCalled();
  await rerender(page(false));
  await fire();
  expect(under).toHaveBeenCalledTimes(1);
});
