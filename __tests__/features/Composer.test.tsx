// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Composer } from '../../src/features/chat/Composer';

let mockBottom = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockBottom }),
}));

const bar = (over: Partial<React.ComponentProps<typeof Composer>> = {}) => (
  <Composer
    replying={null}
    onCancelReply={jest.fn()}
    error={null}
    onSend={jest.fn()}
    {...over}
  />
);

// The keyboard covers the home-bar inset, so only what is over it shows while typing.
test.each([0, 24, 34])(
  'a gap stays under the bar while typing, over an inset of %i',
  async inset => {
    mockBottom = inset;
    await render(bar());
    const { paddingBottom, paddingTop } = StyleSheet.flatten(
      screen.getByTestId('message-bar').props.style,
    );
    expect(paddingBottom - inset).toBeGreaterThan(0);
    expect(paddingBottom - inset).toBe(paddingTop);
  },
);

test('a circle has its chapter, a friend the plus, and Spoiler goes with the message', async () => {
  const onSend = jest.fn();
  const onChange = jest.fn();
  const onPress = jest.fn();
  await render(
    bar({
      onSend,
      chapter: { value: '', onChange },
      plus: { label: 'Lend Ada a book', onPress },
    }),
  );
  await act(() => fireEvent.changeText(screen.getByLabelText('Chapter'), '9'));
  expect(onChange).toHaveBeenCalledWith('9');
  await act(() => fireEvent.press(screen.getByLabelText('Lend Ada a book')));
  expect(onPress).toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByLabelText('Spoiler')));
  await act(() => fireEvent.changeText(screen.getByLabelText('Message'), 'Hi'));
  await act(() => fireEvent.press(screen.getByLabelText('Send')));
  expect(onSend).toHaveBeenCalledWith('Hi', true);
});
