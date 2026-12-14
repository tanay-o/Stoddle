// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import {
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react-native';
import { HeaderHeightContext } from '@react-navigation/elements';

import { useMistSignal } from '../../src/ui/mistScroll';
import type { MistSignal } from '../../src/ui/mistScroll';
import { PageScroll } from '../../src/ui/PageScroll';

const original = Platform.OS;
afterEach(() => {
  Platform.OS = original;
});

/** The padding above the content of a page under a header 80 high. */
async function topPadding(
  os: 'ios' | 'android',
  style?: StyleProp<ViewStyle>,
  headerHeight: number | undefined = 80,
) {
  Platform.OS = os;
  await render(
    <HeaderHeightContext.Provider value={headerHeight}>
      <PageScroll testID="page" contentContainerStyle={style}>
        <Text>Row</Text>
      </PageScroll>
    </HeaderHeightContext.Provider>,
  );
  const page = screen.getByTestId('page');
  expect(page.props.contentInsetAdjustmentBehavior).toBe('automatic');
  return StyleSheet.flatten(page.props.contentContainerStyle)?.paddingTop;
}

test('on Android the content starts below the see-through header', async () => {
  expect(await topPadding('android')).toBe(80);
});

test.each([
  [{ padding: 16 }, 96],
  [{ paddingVertical: 12, padding: 16 }, 92],
  [[{ padding: 16 }, { paddingTop: 4 }], 84],
])('on Android the page keeps its own top space: %j', async (style, top) => {
  expect(await topPadding('android', style)).toBe(top);
});

test('on iPhone the system makes the room, so nothing is added', async () => {
  expect(await topPadding('ios', { paddingTop: 4 })).toBe(4);
});

test('outside a navigator nothing is added', async () => {
  Platform.OS = 'android';
  await render(<PageScroll testID="page" />);
  const page = screen.getByTestId('page');
  expect(
    StyleSheet.flatten(page.props.contentContainerStyle)?.paddingTop,
  ).toBeUndefined();
});

test("scrolling clears the mist behind the dial, and the page's own onScroll still runs", async () => {
  const signals: MistSignal[] = [];
  await renderHook(() => useMistSignal(signal => signals.push(signal)));
  const onScroll = jest.fn();
  await render(<PageScroll testID="page" onScroll={onScroll} />);
  for (const y of [0, 60])
    await fireEvent.scroll(screen.getByTestId('page'), {
      nativeEvent: { contentOffset: { x: 0, y } },
    });
  expect(signals).toEqual([60]);
  expect(onScroll).toHaveBeenCalledTimes(2);
});
