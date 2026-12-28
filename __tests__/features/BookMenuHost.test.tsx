// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Pressable, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { LibraryBook } from '../../src/domain/library';
import { HeldCover } from '../../src/features/HeldCover';
import { holdBook } from '../../src/features/holdBook';
import { BookMenuHost } from '../../src/features/log/BookMenuHost';
import { goTo } from '../../src/features/navigationRef';
import { useBookMenu } from '../../src/stores/bookMenu';
import { useLibrary } from '../../src/stores/library';
import { useLogPage } from '../../src/stores/logPage';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({
  ...jest.requireActual('../../src/features/navigationRef'),
  goTo: jest.fn(),
}));

const book = {
  id: 'b1',
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 300,
  binding: null,
  status: 'want',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
} as LibraryBook;

beforeEach(() => {
  jest.clearAllMocks();
  useBookMenu.setState({ bookId: null });
  useLogPage.setState({ open: null, minimized: false });
  useLibrary.setState({
    books: [book],
    sessions: [],
    covers: {},
    loaded: true,
  });
});

const show = (id: string | null) =>
  render(
    <>
      <HeldCover bookId={id} label="Dune">
        <Text>cover</Text>
      </HeldCover>
      <BookMenuHost />
    </>,
  );
const pick = async (name: string) => {
  await act(() => fireEvent.press(screen.getByRole('button', { name })));
  await act(() => new Promise<void>(done => setTimeout(done, 400)));
};

test('holding a cover opens its Edit menu, and again after it closed', async () => {
  await show('b1');
  expect(screen.queryByText('Edit book')).toBeNull();
  await act(() => fireEvent(screen.getByLabelText('Dune'), 'longPress'));
  expect(screen.getByText('Frank Herbert')).toBeTruthy();
  await pick('Edit book');
  expect(goTo).toHaveBeenCalledWith('Log', 'EditBook', { id: 'b1' });
  await act(() => fireEvent(screen.getByLabelText('Dune'), 'longPress'));
  expect(screen.getByRole('button', { name: 'Edit book' })).toBeTruthy();
});

test('Edit book puts an open Log reading away first, so it isn’t in front', async () => {
  useLogPage.setState({ open: { bookId: 'b1' } as never });
  await show('b1');
  await act(() => fireEvent(screen.getByLabelText('Dune'), 'longPress'));
  await pick('Edit book');
  expect(useLogPage.getState().minimized).toBe(true);
});

test('a screen reader opens it by its action', async () => {
  await show('b1');
  await act(() =>
    fireEvent(screen.getByLabelText('Dune'), 'accessibilityAction', {
      nativeEvent: { actionName: 'longpress' },
    }),
  );
  expect(screen.getByText('Edit book')).toBeTruthy();
});

test('a cover that isn’t on your shelf is only a picture', async () => {
  await show(null);
  expect(screen.queryByLabelText('Dune')).toBeNull();
  await render(
    <Pressable accessibilityLabel="hers" {...holdBook(null)}>
      <Text>x</Text>
    </Pressable>,
  );
  await fireEvent(screen.getByLabelText('hers'), 'longPress');
  expect(useBookMenu.getState().bookId).toBeNull();
});
