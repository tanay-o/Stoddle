// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { LibraryBook } from '../../src/domain/library';
import { PileScreen } from '../../src/features/log/PileScreen';
import { useLibrary } from '../../src/stores/library';
import { useLists } from '../../src/stores/lists';
import { WithGems } from '../../test-support/pageGems';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
  binding: 'oxblood',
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
  ...over,
});

const navigate = jest.fn();
const goBack = jest.fn();
const setOptions = jest.fn();

async function renderList(listId: string) {
  await render(
    <PileScreen
      navigation={{ navigate, goBack, setOptions } as never}
      route={{ params: { listId } } as never}
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useLibrary.setState({
    books: [book('a'), book('b', { status: 'finished' }), book('c')],
    covers: {},
  });
  useLists.setState({
    lists: [{ id: 'l1', name: 'Summer', createdAt: 1, position: 0 }],
    members: { l1: ['b', 'a'] },
  });
});

test('a list shows its books from any pile, newest added first, under its name', async () => {
  await renderList('l1');
  expect(setOptions).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Summer' }),
  );
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('Book b')).toBeLessThan(tree.indexOf('Book a'));
  expect(screen.queryByText('Book c')).toBeNull();
  expect(screen.getByText('2 books')).toBeTruthy();
});

test('an empty list says how to add a book', async () => {
  useLists.setState({ members: {} });
  await renderList('l1');
  expect(
    screen.getByText(
      "Nothing on this list yet. Add a book under Lists, on its Edit book page.",
    ),
  ).toBeTruthy();
});

/** The screen with its gems beside it (0.12.0: List options is a gem). */
function WithHeader({ listId }: { listId: string }) {
  const navigation = React.useMemo(
    () => ({ navigate, goBack, setOptions: () => {} }),
    [],
  );
  return (
    <WithGems>
      <PileScreen
        navigation={navigation as never}
        route={{ params: { listId } } as never}
      />
    </WithGems>
  );
}

test('Delete list asks first, then deletes the list only', async () => {
  const remove = jest.fn(async () => {});
  useLists.setState({ remove });
  await render(<WithHeader listId="l1" />);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'List options' })),
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Delete list' })),
  );
  await act(() => new Promise<void>(done => setTimeout(done, 400)));
  expect(screen.getByText('Delete Summer?')).toBeTruthy();
  expect(screen.getByText('Its books stay on your shelf.')).toBeTruthy();
  expect(remove).not.toHaveBeenCalled();
  // The sheet's own "Delete List"; the menu has closed by now.
  await act(() => fireEvent.press(screen.getByText('Delete list')));
  expect(remove).toHaveBeenCalledWith('l1');
  expect(goBack).toHaveBeenCalled();
});
