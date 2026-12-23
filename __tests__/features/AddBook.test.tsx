// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { insertBook, listBooks, listCovers } from '../../src/data/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';
import { AddBookScreen } from '../../src/features/log/AddBookScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';

jest.mock('react-native-keyboard-controller', () => {
  const { ScrollView } = jest.requireActual('react-native');
  return { KeyboardAwareScrollView: ScrollView };
});

const COVER = 'data:image/jpeg;base64,/9j/AAAA';
const popTo = jest.fn();
const navigate = jest.fn();
const addBook = jest.fn(async () => ({ ok: true as const, id: 'b1' }));
const setInternet = jest.fn(async () => {});
const fetchDetails = jest.fn(async () => true);
let lookup: {
  online: jest.Mock;
  find: jest.Mock;
  search: jest.Mock;
  cover: jest.Mock;
};

async function renderAdd(params?: object) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <AddBookScreen
        navigation={{ popTo, navigate, replace: jest.fn() } as any}
        route={{ params } as any}
      />
    </SafeAreaProvider>,
  );
}

/** Presses without waiting for the handler, which may be waiting on an Alert. */
async function press(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAppearance.setState({ internet: 'ask', setInternet });
  useLibrary.setState({ addBook, fetchDetails });
  lookup = {
    online: jest.fn(async () => true),
    find: jest.fn(),
    search: jest.fn(async () => [
      { title: 'Dune', author: 'Frank Herbert', totalPages: 604, coverId: 7 },
      {
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: null,
        coverId: null,
      },
    ]),
    cover: jest.fn(async () => COVER),
  };
  setBookLookup(lookup as unknown as BookLookup);
});

test('Find online opens Search with what was typed, and sends nothing itself', async () => {
  await renderAdd();
  await act(() => fireEvent.changeText(screen.getByLabelText('Title'), 'dune '));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Author'), 'Herbert'),
  );
  await press('Find online');
  expect(navigate).toHaveBeenCalledWith('Search', { query: 'dune Herbert' });
  expect(lookup.online).not.toHaveBeenCalled();
  expect(lookup.search).not.toHaveBeenCalled();
});

test('a book from Search without its pages keeps its shelf, cover and Open Library ID', async () => {
  await renderAdd({
    title: 'Dune',
    author: 'Frank Herbert',
    cover: COVER,
    olWork: 'OL893414W',
    status: 'next',
    lookedUp: true,
  });
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Total pages'), '604'),
  );
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(addBook).toHaveBeenCalledWith({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    cover: COVER,
    olWork: 'OL893414W',
    status: 'next',
  });
  expect(fetchDetails).toHaveBeenCalledWith('b1');
});

test('another title typed over it is another book: the ID is left out', async () => {
  await renderAdd({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    olWork: 'OL893414W',
  });
  await act(() => fireEvent.changeText(screen.getByLabelText('Title'), 'Emma'));
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(addBook).toHaveBeenCalledWith({
    title: 'Emma',
    author: 'Frank Herbert',
    totalPages: 604,
  });
});

test('a scanned book filled in from Open Library fetches its details and editions once added', async () => {
  await renderAdd({
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    lookedUp: true,
  });
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(fetchDetails).toHaveBeenCalledWith('b1');
});

test('a scanned book opens straight on its free unlock', async () => {
  await renderAdd({
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
  });
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(popTo).toHaveBeenCalledWith('LogHome');
  expect(navigate).toHaveBeenCalledWith('Book', { id: 'b1', unlock: true });
});

test('a book typed in by hand sends nothing once added', async () => {
  await renderAdd();
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Title'), 'Notes'),
  );
  await act(() => fireEvent.changeText(screen.getByLabelText('Author'), 'Me'));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Total pages'), '10'),
  );
  await act(() => fireEvent.press(screen.getByText('Add to my library')));
  expect(addBook).toHaveBeenCalled();
  expect(fetchDetails).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

test('Find online is not offered with lookups off, or for a scanned book', async () => {
  useAppearance.setState({ internet: 'never' });
  await renderAdd();
  expect(screen.queryByText('Find online')).toBeNull();

  useAppearance.setState({ internet: 'ask' });
  await renderAdd({ isbn: '9780441172719' });
  expect(screen.queryByText('Find online')).toBeNull();
});

describe('a book already on the shelf', () => {
  const ISBN = '9780441172719';
  const OTHER = '9780141439587';
  const mine = (over: object = {}) =>
    ({
      id: 'mine',
      isbn: null,
      importKey: null,
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 604,
      status: 'want',
      ...over,
    } as any);
  const params = { title: 'Dune', author: 'Frank Herbert', totalPages: 604 };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    useLibrary.setState({ books: [], covers: {} });
  });

  /** Taps a choice on the sheet, and lets it close. */
  async function choose(text: string) {
    await press(text);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
  }

  test('a sure match opens your copy and adds nothing', async () => {
    useLibrary.setState({ books: [mine()] });
    await renderAdd(params);
    await press('Add to my library');
    expect(
      screen.getByText('“Dune” is already on your shelf.'),
    ).toBeTruthy();
    expect(addBook).not.toHaveBeenCalled();
    await choose('Open My Copy');
    expect(popTo).toHaveBeenCalledWith('LogHome');
    expect(navigate).toHaveBeenCalledWith('Book', { id: 'mine' });
    expect(addBook).not.toHaveBeenCalled();
  });

  test('page counts that differ ask, and a new book can still be added', async () => {
    useLibrary.setState({ books: [mine({ totalPages: 412 })] });
    await renderAdd(params);
    await press('Add to my library');
    expect(screen.getByText('Is this the book on your shelf?')).toBeTruthy();
    expect(
      screen.getByText(
        '“Dune” by Frank Herbert on your shelf has 412 pages. This one has 604.',
      ),
    ).toBeTruthy();
    await choose('Add as a New Book');
    expect(addBook).toHaveBeenCalledWith(params);
  });

  test('another edition says so', async () => {
    useLibrary.setState({ books: [mine({ isbn: OTHER })] });
    await renderAdd({ ...params, isbn: ISBN });
    await press('Add to my library');
    expect(screen.getByText(/another edition, with its own ISBN/)).toBeTruthy();
  });

  test('your copy gains the scanned ISBN, and the cover it lacked, and keeps the rest', async () => {
    const db = await migratedMemoryDb();
    configureServices({ db: Promise.resolve(db) } as any);
    const shelved = {
      ...mine({ totalPages: 412, rating: 4, status: 'finished' }),
      binding: null,
      addedAt: 1,
      finishedAt: 5,
      pageFloor: 0,
      startedAt: 2,
      review: null,
      stoppedPage: null,
      dnfReason: null,
    };
    await insertBook(db, shelved);
    useLibrary.setState({ books: [shelved] });
    await renderAdd({ ...params, isbn: ISBN, cover: COVER });
    await press('Add to my library');
    await choose('Use My Copy');
    expect(await listBooks(db)).toEqual([
      expect.objectContaining({
        id: 'mine',
        isbn: ISBN,
        owned: true,
        totalPages: 412,
        rating: 4,
        status: 'finished',
      }),
    ]);
    expect(await listCovers(db)).toEqual({ mine: COVER });
    expect(navigate).toHaveBeenCalledWith('Book', { id: 'mine' });
  });

  test('a book with a mistake in it says that first', async () => {
    useLibrary.setState({ books: [mine()] });
    await renderAdd({ ...params, totalPages: undefined });
    await press('Add to my library');
    expect(
      screen.getByText('Total pages must be a whole number above 0.'),
    ).toBeTruthy();
    expect(addBook).not.toHaveBeenCalled();
  });
});
