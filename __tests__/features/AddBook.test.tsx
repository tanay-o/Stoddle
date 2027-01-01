// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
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
const replace = jest.fn();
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
        navigation={{ popTo, navigate, replace } as any}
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
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Title'), 'dune '),
  );
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Author'), 'Herbert'),
  );
  await press('Look online');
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
  await act(() => fireEvent.press(screen.getByText('Add to my shelf')));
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
  await press('Add to my shelf');
  await press('Reading next');
  expect(addBook).toHaveBeenCalledWith({
    title: 'Emma',
    author: 'Frank Herbert',
    totalPages: 604,
    status: 'next',
  });
});

test('a scanned book goes on to its photos, with what was typed', async () => {
  await renderAdd({
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    lookedUp: true,
    cover: COVER,
    lastShelf: 'want',
  });
  expect(screen.queryByText('Add to my shelf')).toBeNull();
  await press('Next');
  expect(replace).toHaveBeenCalledWith('ScannedBook', {
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 0,
    cover: COVER,
    lookedUp: true,
    lastShelf: 'want',
  });
  expect(addBook).not.toHaveBeenCalled();
});

test('only Reading now needs the page count', async () => {
  await renderAdd({ title: 'Dune', author: 'Frank Herbert' });
  await press('Add to my shelf');
  await press('Reading now');
  expect(
    screen.getByText('Total pages needs a whole number, 1 or more.'),
  ).toBeTruthy();
  expect(addBook).not.toHaveBeenCalled();
  await press('Add to my shelf');
  await press('Want to read');
  expect(addBook).toHaveBeenCalledWith({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 0,
    status: 'want',
  });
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
  await press('Add to my shelf');
  await press('Reading now');
  expect(addBook).toHaveBeenCalled();
  expect(popTo).toHaveBeenCalledWith('LogHome');
  expect(fetchDetails).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

test('Find online is not offered with lookups off, or for a scanned book', async () => {
  useAppearance.setState({ internet: 'never' });
  await renderAdd();
  expect(screen.queryByText('Look online')).toBeNull();

  useAppearance.setState({ internet: 'ask' });
  await renderAdd({ isbn: '9780441172719' });
  expect(screen.queryByText('Look online')).toBeNull();
});

describe('a book already on the shelf', () => {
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
    await press('Add to my shelf');
    expect(screen.getByText('“Dune” is already on your shelf.')).toBeTruthy();
    expect(addBook).not.toHaveBeenCalled();
    await choose('Open my copy');
    expect(popTo).toHaveBeenCalledWith('LogHome');
    expect(navigate).toHaveBeenCalledWith('Book', { id: 'mine' });
    expect(addBook).not.toHaveBeenCalled();
  });

  test('page counts that differ ask, and a new book can still be added', async () => {
    useLibrary.setState({ books: [mine({ totalPages: 412 })] });
    await renderAdd(params);
    await press('Add to my shelf');
    expect(screen.getByText('Is this the book on your shelf?')).toBeTruthy();
    expect(
      screen.getByText(
        '“Dune” by Frank Herbert on your shelf has 412 pages. This one has 604.',
      ),
    ).toBeTruthy();
    await choose('Add as a new book');
    await choose('Finished');
    expect(addBook).toHaveBeenCalledWith({ ...params, status: 'finished' });
  });

  test('a book with no author can be added (2026-12-30)', async () => {
    await renderAdd({ ...params, title: 'Granta 40', author: undefined });
    await press('Add to my shelf');
    await choose('Finished');
    expect(addBook).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Granta 40', author: '' }),
    );
  });

  test('a book with a mistake in it says that first', async () => {
    useLibrary.setState({ books: [mine()] });
    await renderAdd({ ...params, title: undefined });
    await press('Add to my shelf');
    expect(screen.getByText('Add the title first.')).toBeTruthy();
    expect(addBook).not.toHaveBeenCalled();
  });
});
