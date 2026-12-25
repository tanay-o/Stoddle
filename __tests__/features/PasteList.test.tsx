// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { PasteListScreen } from '../../src/features/log/PasteListScreen';
import { PastedBooksScreen } from '../../src/features/log/PastedBooksScreen';
import { pastedConsent } from '../../src/features/lookupConsent';
import { useAppearance } from '../../src/stores/appearance';
import { useImporting } from '../../src/stores/importing';
import { useLibrary } from '../../src/stores/library';
import { usePastedList } from '../../src/stores/pastedList';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const hit = (title: string, author: string) => ({
  title,
  author,
  totalPages: 200,
  coverId: null,
});
let search: jest.Mock;
let importBooks: jest.Mock;
let alert: jest.SpyInstance;
const onFound = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  search = jest.fn(async (title: string) =>
    title === 'Lost'
      ? []
      : [hit(title, 'Jane Austen'), hit(title, 'Someone Else')],
  );
  setBookLookup({ online: async () => true, search } as unknown as BookLookup);
  importBooks = jest.fn(async (books: unknown[]) => ({
    added: books.length,
    already: 0,
    filled: 0,
  }));
  useLibrary.setState({
    books: [],
    covers: {},
    importBooks,
    missingDetails: () => [],
  });
  useImporting.setState({ begin: jest.fn(() => false) });
  useAppearance.setState({ internet: 'always' });
});

async function press(text: string | RegExp) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
}

async function paste(text: string) {
  await render(<PasteListScreen onFound={onFound} />);
  await act(async () => {
    fireEvent.changeText(
      screen.getByLabelText('Your books, one per line'),
      text,
    );
  });
  await press('Find books');
}

test('asks once for the whole list, and looks nothing up before a yes', async () => {
  useAppearance.setState({ internet: 'ask' });
  await paste('Emma\nPersuasion');
  expect(alert.mock.calls[0][1]).toBe(pastedConsent(2).message);
  expect(search).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () =>
    buttons.find(b => b.text === 'Allow once')?.onPress?.(),
  );
  expect(search).toHaveBeenCalledTimes(2);
  expect(onFound).toHaveBeenCalled();
});

test('with Never, nothing is sent and every book can still get a shelf', async () => {
  useAppearance.setState({ internet: 'never' });
  await paste('Emma');
  expect(alert).not.toHaveBeenCalled();
  expect(search).not.toHaveBeenCalled();
  expect(usePastedList.getState().books[0].state).toBe('typed');
  expect(onFound).toHaveBeenCalled();
});

test('an empty box and a Stoddle export say what to do', async () => {
  await paste(' ');
  expect(screen.getByText(/a title or an ISBN first/)).toBeTruthy();
  await act(async () => {
    fireEvent.changeText(
      screen.getByLabelText('Your books, one per line'),
      '{"format":"stoddle-export"}',
    );
  });
  await press('Find books');
  expect(screen.getByText(/This is a Stoddle export/)).toBeTruthy();
  expect(onFound).not.toHaveBeenCalled();
});

test('each book gets its own shelf, another match, or is left out', async () => {
  usePastedList.getState().read('Emma\nPersuasion\nLost');
  await usePastedList.getState().find();
  await render(<PastedBooksScreen />);
  expect(screen.getByText('3 books in your list')).toBeTruthy();
  expect(
    screen.getByText("Not found. It's added as you typed it."),
  ).toBeTruthy();

  await press('Emma');
  await press('Finished');
  expect(usePastedList.getState().books.map(b => b.status)).toEqual([
    'finished',
    'want',
    'want',
  ]);

  await press('Persuasion');
  await press('Leave it out');
  expect(screen.getByText('Left out')).toBeTruthy();

  await press('Add 2 books');
  expect(importBooks.mock.calls[0][0]).toMatchObject([
    { title: 'Emma', author: 'Jane Austen', status: 'finished' },
    { title: 'Lost', status: 'want' },
  ]);
  expect(screen.getByText('Added 2 books')).toBeTruthy();
});

test('Choose another match opens the other results', async () => {
  usePastedList.getState().read('Emma');
  await usePastedList.getState().find();
  await render(<PastedBooksScreen />);
  await press('Emma');
  await press('Choose another match');
  expect(
    screen.getByRole('button', { name: 'Emma', selected: true }),
  ).toBeTruthy();
  await press(/Someone Else/);
  expect(usePastedList.getState().books[0].match?.author).toBe('Someone Else');
});

describe('a book already on the shelf', () => {
  const here = {
    id: 'h1',
    title: 'Emma',
    author: 'Jane Austen',
    isbn: '9780141439587',
    importKey: null,
    totalPages: 474,
    status: 'finished',
    binding: null,
  };
  const joinEditions = jest.fn(async () => {});
  beforeEach(async () => {
    // Not on the shelf yet as it is read, so it is looked up.
    usePastedList.getState().read('Emma');
    useLibrary.setState({ books: [here] as never, joinEditions });
    await usePastedList.getState().find();
    await render(<PastedBooksScreen />);
  });

  test('can be joined, and the join taken back', async () => {
    expect(
      screen.getByText('Already on your shelf, under Finished'),
    ).toBeTruthy();
    await press('Emma');
    expect(screen.getByText('On Finished · 474 pages')).toBeTruthy();
    await press('Join with my copy');
    expect(screen.getByText('Joined with your copy, on Finished')).toBeTruthy();
    await press('Emma');
    expect(
      screen.getByRole('button', {
        name: 'Joined with my copy',
        selected: true,
      }),
    ).toBeTruthy();
    await press('Joined with my copy');
    expect(
      screen.getByText('Already on your shelf, under Finished'),
    ).toBeTruthy();
    expect(joinEditions).not.toHaveBeenCalled();
  });

  test('is joined only when the list is added', async () => {
    await press('Emma');
    await press('Join with my copy');
    await press('Join 1 book');
    expect(joinEditions).toHaveBeenCalledWith([
      { bookId: 'h1', isbn: null, pages: 200 },
    ]);
    expect(importBooks).toHaveBeenCalledWith([]);
    expect(screen.getByText('Joined 1 book')).toBeTruthy();
  });
});

test('saving that fails says so and keeps the list', async () => {
  importBooks.mockRejectedValueOnce(new Error('disk'));
  usePastedList.getState().read('Emma');
  await usePastedList.getState().find();
  await render(<PastedBooksScreen />);
  await press('Add 1 book');
  expect(screen.getByText(/Nothing was added/)).toBeTruthy();
  expect(screen.getByText('Emma')).toBeTruthy();
});
