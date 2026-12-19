// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { DEFAULT_PLACE } from '../../src/domain/paintingPlace';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { CreateCircleScreen } from '../../src/features/home/CreateCircleScreen';
import { useCircles } from '../../src/stores/circles';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigation = { replace: jest.fn(), getParent: () => undefined };
let createCircle: jest.Mock;

beforeEach(() => {
  createCircle = jest.fn(async () => ({ ok: true, id: 'c1' }));
  useCircles.setState({ createCircle, openCircle: jest.fn() } as any);
});

test('a chat-only circle needs just a name, and wears the painting chosen', async () => {
  await render(
    <GestureHandlerRootView>
      <CreateCircleScreen navigation={navigation as any} route={{} as any} />
    </GestureHandlerRootView>,
  );
  await act(() =>
    fireEvent.press(screen.getByRole('tab', { name: 'Chat only' })),
  );
  expect(screen.queryByText('Total pages')).toBeNull();
  await act(() =>
    fireEvent.changeText(
      screen.getByPlaceholderText('Thursday book club'),
      'Thursday chats',
    ),
  );
  await act(() =>
    fireEvent.press(
      screen.getByRole('radio', {
        name: 'At the Seaside, William Merritt Chase',
      }),
    ),
  );
  expect(
    screen.getByText('At the Seaside, William Merritt Chase, ca. 1892'),
  ).toBeTruthy();
  // The painting can be placed before the circle exists.
  expect(
    screen.getByTestId('painting-placer', { includeHiddenElements: true }),
  ).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Create circle' })),
  );
  expect(createCircle).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'Thursday chats',
      noBook: true,
      background: 6,
      backgroundPlace: DEFAULT_PLACE,
    }),
  );
  expect(navigation.replace).toHaveBeenCalledWith('CircleHome');
});

test('a circle for a book still asks for the book, with no background by default', async () => {
  await render(
    <GestureHandlerRootView>
      <CreateCircleScreen navigation={navigation as any} route={{} as any} />
    </GestureHandlerRootView>,
  );
  expect(screen.getByText('Total pages')).toBeTruthy();
  expect(screen.getByText('The circle wears its binding.')).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Create circle' })),
  );
  expect(createCircle.mock.calls[0][0].noBook).toBeUndefined();
  expect(createCircle.mock.calls[0][0].background).toBeUndefined();
});
