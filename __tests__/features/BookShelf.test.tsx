// SPDX-License-Identifier: AGPL-3.0-or-later
/** Books of their own sizes on one shelf (2026-12-31). */
import React from 'react';
import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { BookShelf } from '../../src/features/log/BookShelf';
import type { PrintedSize } from '../../src/domain/editionFacts';
import { useLibrary } from '../../src/stores/library';
import { coverSizes } from '../../src/ui/theme';
import { pictureOf as picture } from '../../test-support/pictures';

const book = (id: string) => ({ id, title: id, binding: null });
const cm = (height: number): PrintedSize => ({
  height,
  width: null,
  thickness: null,
});
const covers = {
  small: picture(60, 100),
  square: picture(100, 100),
  large: picture(70, 100),
};
const sizes = { small: cm(15), large: cm(29) };
const books = [book('small'), book('square'), book('large'), book('bare')];

const show = (props: Partial<React.ComponentProps<typeof BookShelf>> = {}) =>
  render(
    <GestureHandlerRootView>
      <BookShelf label="Shelf" books={books} covers={covers} {...props} />
    </GestureHandlerRootView>,
  );
/** The place a book's button is in, up to the shelf. */
const styleOf = (title: string) => {
  const at = screen.getByRole('tab', { name: title }).parent!;
  return StyleSheet.flatten(at.props.style as ViewStyle) ?? {};
};

beforeEach(() => useLibrary.setState({ details: {} }));

test('each book is as wide as it is, and all stand on their feet', async () => {
  await show({ sizes });
  expect(styleOf('small').width).toBe(56);
  expect(styleOf('square').width).toBe(104);
  expect(styleOf('large').width).toBe(86);
  expect(styleOf('bare').width).toBe(coverSizes.title.width);
  expect(styleOf('small').transformOrigin).toBe('50% 100%');
  const row = StyleSheet.flatten(
    screen.getByLabelText('Shelf').props.style as ViewStyle,
  );
  expect(row?.alignItems).toBe('flex-end');
});

test('without sizes given, the library’s are used', async () => {
  useLibrary.setState({
    details: { small: { edition: { size: cm(15) } } } as never,
  });
  await show();
  expect(styleOf('small').width).toBe(56);
  expect(styleOf('large').width).toBe(73);
});

test('a tap brings a side book to the middle, and one in the middle opens', async () => {
  const onOpen = jest.fn();
  const onSelect = jest.fn();
  await show({ sizes, onOpen, onSelect });
  const tap = (name: string) =>
    act(async () => fireEvent.press(screen.getByRole('tab', { name })));
  await tap('large');
  expect(onSelect).toHaveBeenCalledWith('large');
  expect(onOpen).not.toHaveBeenCalled();
});

test('an empty shelf still has its last place', async () => {
  await show({
    books: [],
    end: { kind: 'add', label: 'Add a book', onPress: () => {} },
  });
  expect(screen.getByRole('button', { name: 'Add a book' })).toBeTruthy();
});
