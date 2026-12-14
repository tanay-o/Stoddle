// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import { DEFAULT_PLACE, withFocus } from '../../src/domain/paintingPlace';
import { PaintingPlacer } from '../../src/features/circle/PaintingPlacer';

const hidden = { includeHiddenElements: true };

async function setup(place = DEFAULT_PLACE) {
  const onPlace = jest.fn();
  await render(
    <GestureHandlerRootView>
      <PaintingPlacer id={2} name="Thursday" place={place} onPlace={onPlace} />
    </GestureHandlerRootView>,
  );
  return onPlace;
}

test('previews Reading now first, then the card and the chat', async () => {
  await setup();
  expect(screen.getByTestId('painting-preview-reading', hidden)).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Card')));
  expect(screen.getByTestId('painting-preview-card', hidden)).toBeTruthy();
  expect(screen.getByText('Thursday')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Chat')));
  expect(screen.getByTestId('painting-preview-chat', hidden)).toBeTruthy();
});

test('Centre puts only this view back in the middle', async () => {
  const moved = withFocus(
    withFocus(DEFAULT_PLACE, 'reading', { x: 0.1, y: 0.2 }),
    'card',
    { x: 0.9, y: 0.9 },
  );
  const onPlace = await setup(moved);
  await act(() =>
    fireEvent.press(screen.getByLabelText(/^Centre the painting/)),
  );
  expect(onPlace).toHaveBeenCalledWith({
    ...moved,
    reading: { x: 0.5, y: 0.5 },
  });
});

test('a drag places the painting in this view, saved when the finger lifts', async () => {
  const onPlace = await setup();
  await act(() =>
    fireEvent(
      screen.getByTestId('painting-preview-reading', hidden),
      'layout',
      {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 220 } },
      },
    ),
  );
  act(() =>
    fireGestureHandler(getByGestureTestId('painting-drag'), [
      { state: State.BEGAN, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: 40, translationY: 0 },
      { state: State.END, translationX: 40, translationY: 0 },
    ]),
  );
  expect(onPlace).toHaveBeenCalledTimes(1);
  const place = onPlace.mock.calls[0][0];
  expect(place.reading.x).toBeLessThan(0.5);
  expect(place.card).toEqual(DEFAULT_PLACE.card);
});
