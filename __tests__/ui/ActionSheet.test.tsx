// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * On iOS the sheet is a native modal, and a screen or sheet opened while it is still closing is
 * dropped. So a choice that opens something waits for `onDismissed`.
 */
import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';

import { ActionSheet, DISMISS_FALLBACK_MS } from '../../src/ui/ActionSheet';
import { MoveIcon } from '../../src/ui/icons';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

function Harness({
  onChoose,
  onDismissed,
}: {
  onChoose: () => void;
  onDismissed: () => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <ActionSheet
      visible={open}
      actions={[{ title: 'Edit book', onPress: onChoose }]}
      onClose={() => setOpen(false)}
      onDismissed={onDismissed}
    />
  );
}

const original = Platform.OS;
afterEach(() => {
  Platform.OS = original;
  jest.useRealTimers();
});

test('a choice runs first, then onDismissed once the sheet has closed', async () => {
  const order: string[] = [];
  await render(
    <Harness
      onChoose={() => order.push('choose')}
      onDismissed={() => order.push('dismissed')}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Edit book')));
  expect(order).toEqual(['choose', 'dismissed']);
});

test('Cancel also reports the sheet gone, once', async () => {
  const dismissed = jest.fn();
  await render(<Harness onChoose={() => {}} onDismissed={dismissed} />);
  await act(() => fireEvent.press(screen.getByText('Cancel')));
  expect(dismissed).toHaveBeenCalledTimes(1);
});

test('if iOS never reports the close, onDismissed still runs, once, after the fallback', async () => {
  jest.useFakeTimers();
  const dismissed = jest.fn();
  // A sheet whose Modal never closes (as if iOS lost the dismiss).
  await render(
    <ActionSheet
      visible
      actions={[{ title: 'Edit book', onPress: () => {} }]}
      onClose={() => {}}
      onDismissed={dismissed}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Edit book')));
  expect(dismissed).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(DISMISS_FALLBACK_MS));
  expect(dismissed).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(DISMISS_FALLBACK_MS));
  expect(dismissed).toHaveBeenCalledTimes(1);
});

test('on Android it runs straight after the choice', async () => {
  Platform.OS = 'android';
  const order: string[] = [];
  await render(
    <ActionSheet
      visible
      actions={[{ title: 'Edit book', onPress: () => order.push('choose') }]}
      onClose={() => {}}
      onDismissed={() => order.push('dismissed')}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Edit book')));
  expect(order).toEqual(['choose', 'dismissed']);
});

/** What the words are drawn with, by their text. */
const drawn = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style);

test("the title and the message are easy to read, and don't look the same", async () => {
  await render(
    <ActionSheet
      visible
      title="Stoddle closed by itself last time"
      message="Send a report?"
      actions={[]}
      onClose={() => {}}
    />,
  );
  const title = drawn('Stoddle closed by itself last time');
  const message = drawn('Send a report?');
  expect(title.fontSize).toBe(16);
  expect(message.fontSize).toBe(14);
  expect(message.lineHeight).toBe(23);
  expect(title.color).not.toBe(message.color);
});

test('a message on its own is as dark as a title', async () => {
  await render(
    <ActionSheet visible title="Title" actions={[]} onClose={() => {}} />,
  );
  const ink = drawn('Title').color;
  await screen.rerender(
    <ActionSheet
      visible
      message="On its own"
      actions={[]}
      onClose={() => {}}
    />,
  );
  expect(drawn('On its own').color).toBe(ink);
});

test('with a picture it is a list: its title and line at the top, then icons and what each is now', async () => {
  const choose = jest.fn();
  await render(
    <ActionSheet
      visible
      title="Dune"
      top={{
        picture: <View testID="cover" />,
        line: 'Frank Herbert',
        size: { width: 92, height: 135 },
      }}
      actions={[
        {
          title: 'Move to…',
          Icon: MoveIcon,
          value: 'Reading now',
          onPress: choose,
        },
        {
          title: 'Remove',
          destructive: true,
          startsGroup: true,
          onPress: () => {},
        },
      ]}
      onClose={() => {}}
    />,
  );
  expect(screen.getByTestId('cover')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Dune' })).toBeTruthy();
  expect(screen.getByText('Frank Herbert')).toBeTruthy();
  const move = screen.getByRole('button', { name: 'Move to…' });
  expect(move.props.accessibilityValue).toEqual({ text: 'Reading now' });
  await act(() => fireEvent.press(move));
  expect(choose).toHaveBeenCalledTimes(1);
});

const about = {
  picture: <View testID="cover" />,
  size: { width: 92, height: 135 },
  line: 'Dune',
};

test('a menu shows its message, ticks what is chosen and keeps a pinned choice', async () => {
  const add = jest.fn();
  await render(
    <ActionSheet
      visible
      title="Lists"
      message="They stay on this phone."
      top={about}
      actions={[
        { title: 'Summer', chosen: true, onPress: () => {} },
        { title: 'Winter', chosen: false, onPress: () => {} },
        { title: 'New list…', pinned: true, onPress: add },
      ]}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText('They stay on this phone.')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Summer', selected: true }),
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Winter', selected: false }),
  ).toBeTruthy();
  const scrolls = within(screen.getByTestId('menu-list'));
  expect(scrolls.getByText('Winter')).toBeTruthy();
  expect(scrolls.queryByText('New list…')).toBeNull();
  await act(() => fireEvent.press(screen.getByText('New list…')));
  expect(add).toHaveBeenCalledTimes(1);
});

test('a list that goes on below fades at its foot until its end is reached', async () => {
  await render(
    <ActionSheet
      visible
      title="Lists"
      top={about}
      actions={[{ title: 'Summer', onPress: () => {} }]}
      onClose={() => {}}
    />,
  );
  const fade = () =>
    screen.queryByTestId('menu-fade', { includeHiddenElements: true });
  const list = screen.getByTestId('menu-list');
  expect(fade()).toBeNull();
  await act(async () => {
    fireEvent(list, 'layout', { nativeEvent: { layout: { height: 300 } } });
    fireEvent(list, 'contentSizeChange', 390, 700);
  });
  expect(fade()).toBeTruthy();
  await act(async () => {
    fireEvent.scroll(list, { nativeEvent: { contentOffset: { y: 400 } } });
  });
  expect(fade()).toBeNull();
});

test('a choice can leave the menu open', async () => {
  const close = jest.fn();
  const choose = jest.fn();
  await render(
    <ActionSheet
      visible
      title="Condition"
      top={about}
      actions={[{ title: 'Not set', staysOpen: true, onPress: choose }]}
      onClose={close}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Not set')));
  expect(choose).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
});
