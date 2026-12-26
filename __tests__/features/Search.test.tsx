// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { SearchHit } from '../../src/domain/bookLookup';
import type { LibraryBook } from '../../src/domain/library';
import { BookPreviewScreen } from '../../src/features/log/BookPreviewScreen';
import { SearchScreen } from '../../src/features/log/SearchScreen';
import { FIND_CONSENT } from '../../src/features/lookupConsent';
import { useAppearance } from '../../src/stores/appearance';
import { useBookSearch } from '../../src/stores/bookSearch';
import { useLibrary } from '../../src/stores/library';

const navigate = jest.fn();
const popTo = jest.fn();
const addBook = jest.fn();
const fetchDetails = jest.fn(async () => true);
let online: jest.Mock;
let searchPage: jest.Mock;
let cover: jest.Mock;
let description: jest.Mock;
let alert: jest.SpyInstance;

const hit = (n: number, over: Partial<SearchHit> = {}): SearchHit => ({
  title: `Found ${n}`,
  author: 'Someone',
  totalPages: 100 + n,
  coverId: n,
  workId: `OL${n}W`,
  year: '1990',
  ...over,
});
const five = (page: number) =>
  Array.from({ length: 5 }, (_, i) => hit((page - 1) * 5 + i + 1));
const mine = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 604,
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
  ...over,
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const inApp = (children: React.ReactNode) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>{children}</SafeAreaProvider>,
  );

const openSearch = (params?: object) =>
  inApp(
    <SearchScreen
      navigation={{ navigate, popTo } as any}
      route={{ params } as any}
    />,
  );
const field = () => screen.getByLabelText('Title, author or ISBN');
async function type(text: string) {
  await act(async () => {
    fireEvent.changeText(field(), text);
  });
}
async function press(name: string) {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
}
async function answer(button: string) {
  const buttons = alert.mock.calls.at(-1)[2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () => buttons.find(b => b.text === button)?.onPress?.());
}
async function nearEnd() {
  await act(async () => {
    fireEvent(screen.getByTestId('search-list'), 'endReached');
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAppearance.setState({ internet: 'always' });
  addBook.mockResolvedValue({ ok: true, id: 'new' });
  useLibrary.setState({
    books: [],
    covers: {},
    sessions: [],
    addBook,
    fetchDetails,
  });
  online = jest.fn(async () => true);
  searchPage = jest.fn(async (_query: string, page: number) => ({
    hits: five(page),
    total: 50,
  }));
  cover = jest.fn(async (id: number) => `data:image/jpeg;base64,${id}`);
  description = jest.fn(async () => 'What it is about.');
  setBookLookup({
    online,
    searchPage,
    cover,
    description,
  } as unknown as BookLookup);
});
afterEach(() => jest.restoreAllMocks());

describe('Search', () => {
  test('typing shows your own books and sends nothing', async () => {
    useLibrary.setState({ books: [mine('a'), mine('b', { title: 'Emma' })] });
    await openSearch();
    await type('dun');
    expect(screen.getByText('On your shelf')).toBeTruthy();
    expect(screen.queryByText('Emma')).toBeNull();
    await press('Dune, Frank Herbert, Want to read');
    expect(navigate).toHaveBeenCalledWith('Book', { id: 'a' });
    expect(online).not.toHaveBeenCalled();
    expect(searchPage).not.toHaveBeenCalled();
  });

  test('more than five of your books wait behind Show all', async () => {
    useLibrary.setState({
      books: Array.from({ length: 7 }, (_, i) =>
        mine(`b${i}`, { title: `Dune ${i}` }),
      ),
    });
    await openSearch();
    await type('dune');
    expect(screen.queryByText('Dune 5')).toBeNull();
    await press('Show all 7');
    expect(screen.getByText('Dune 6')).toBeTruthy();
  });

  test('Search brings five books with their covers, and the end of the list five more', async () => {
    await openSearch();
    await type('found');
    await press('Search');
    expect(searchPage.mock.calls).toEqual([['found', 1]]);
    expect(screen.getByText('Found 5')).toBeTruthy();
    expect(screen.queryByText('Found 6')).toBeNull();
    expect(screen.getAllByText(/^1990 · 10\d pages$/)).toHaveLength(5);
    expect(cover).toHaveBeenCalledTimes(5);
    await nearEnd();
    expect(searchPage).toHaveBeenLastCalledWith('found', 2);
    expect(searchPage).toHaveBeenCalledTimes(2);
    expect(useBookSearch.getState().hits).toHaveLength(10);
  });

  test('after 20 books the next come only from Show more', async () => {
    await openSearch();
    await type('found');
    await press('Search');
    const more = () => screen.queryByRole('button', { name: 'Show more' });
    expect(more()).toBeNull();
    for (let i = 0; i < 6; i++) await nearEnd();
    expect(searchPage).toHaveBeenCalledTimes(4);
    expect(more()).toBeTruthy();
    await press('Show more');
    expect(searchPage).toHaveBeenLastCalledWith('found', 5);
    expect(more()).toBeNull();
  });

  test("the keyboard's Search key searches too", async () => {
    await openSearch();
    await type('found');
    await act(async () => {
      fireEvent(field(), 'submitEditing');
    });
    expect(searchPage).toHaveBeenCalledTimes(1);
  });

  test('nothing is searched with nothing typed', async () => {
    await openSearch();
    await press('Search');
    expect(searchPage).not.toHaveBeenCalled();
    expect(screen.getByText('Find any book')).toBeTruthy();
  });

  test('Ask Each Time asks once for the whole search, and Don’t Allow sends nothing', async () => {
    useAppearance.setState({ internet: 'ask' });
    await openSearch({ query: 'found' });
    expect(online).not.toHaveBeenCalled();
    await press('Search');
    expect(alert.mock.calls[0].slice(0, 2)).toEqual([
      FIND_CONSENT.title,
      FIND_CONSENT.message,
    ]);
    await answer("Don't allow");
    expect(searchPage).not.toHaveBeenCalled();
    await press('Search');
    await answer('Allow once');
    await nearEnd();
    expect(searchPage).toHaveBeenCalledTimes(2);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  test('offline says so, keeps your shelf, and tries again', async () => {
    useLibrary.setState({ books: [mine('a')] });
    online.mockResolvedValueOnce(false);
    await openSearch({ query: 'dune' });
    await press('Search');
    expect(screen.getByText("You're offline")).toBeTruthy();
    expect(screen.getByText('On your shelf')).toBeTruthy();
    expect(searchPage).not.toHaveBeenCalled();
    await press('Try again');
    expect(searchPage).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("You're offline")).toBeNull();
  });

  test('with Internet set to Never only your shelf is searched', async () => {
    useAppearance.setState({ internet: 'never' });
    useLibrary.setState({ books: [mine('a')] });
    await openSearch({ query: 'dune' });
    await press('Search');
    expect(screen.getByText('On your shelf')).toBeTruthy();
    expect(screen.getByText('Internet lookups are off')).toBeTruthy();
    expect(online).not.toHaveBeenCalled();
    expect(searchPage).not.toHaveBeenCalled();
  });

  test('the next five failing keeps the books, and Try again brings them', async () => {
    await openSearch({ query: 'found' });
    await press('Search');
    searchPage.mockRejectedValueOnce(new LookupError('timeout', 'slow'));
    await nearEnd();
    expect(screen.getByText('Found 1')).toBeTruthy();
    expect(screen.getByText("The next books didn't come")).toBeTruthy();
    await press('Try again');
    expect(useBookSearch.getState().hits).toHaveLength(10);
  });

  test('nothing found offers to type the book in', async () => {
    searchPage.mockResolvedValue({ hits: [], total: 0 });
    await openSearch({ query: 'zzz' });
    await press('Search');
    expect(screen.getByText('No books found')).toBeTruthy();
    await press('Fill it in yourself');
    expect(popTo).toHaveBeenCalledWith('AddBook', {
      title: expect.any(String),
    });
  });

  test('a result you have says so and opens your copy; another opens its preview', async () => {
    useLibrary.setState({ books: [mine('a', { olWork: 'OL1W' })] });
    await openSearch({ query: 'found' });
    await press('Search');
    await press('Found 1, Someone, 1990 · 101 pages, On your shelf');
    expect(navigate).toHaveBeenLastCalledWith('Book', { id: 'a' });
    await press('Found 2, Someone, 1990 · 102 pages');
    expect(navigate).toHaveBeenLastCalledWith('BookPreview', { key: 'OL2W' });
  });

  test('Clear and leaving let the results go', async () => {
    const view = await openSearch({ query: 'found' });
    await press('Search');
    await press('Clear search');
    expect(screen.queryByText('Found 1')).toBeNull();
    await type('found');
    await press('Search');
    await act(async () => view.unmount());
    expect(useBookSearch.getState().hits).toEqual([]);
  });
});

describe('the preview', () => {
  async function openPreview(over: Partial<SearchHit> = {}) {
    searchPage.mockResolvedValue({ hits: [hit(1, over)], total: 1 });
    await act(async () => {
      await useBookSearch.getState().search('found');
    });
    await inApp(
      <BookPreviewScreen
        navigation={{ navigate, popTo } as any}
        route={{ params: { key: 'OL1W' } } as any}
      />,
    );
  }

  /** Add to my shelf, then a shelf in its menu, which closes. */
  async function addTo(shelf: string) {
    await press('Add to my shelf');
    await press(shelf);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
  }
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('shows what Open Library says, and a tap on a shelf adds it there', async () => {
    await openPreview();
    expect(description).toHaveBeenCalledWith('OL1W');
    expect(screen.getByText('What it is about.')).toBeTruthy();
    await press('Add to my shelf');
    expect(addBook).not.toHaveBeenCalled();
    await press('Finished');
    expect(addBook).toHaveBeenCalledWith({
      title: 'Found 1',
      author: 'Someone',
      totalPages: 101,
      cover: 'data:image/jpeg;base64,1',
      olWork: 'OL1W',
      status: 'finished',
    });
    expect(fetchDetails).toHaveBeenCalledWith('new');
  });

  test('a typed ISBN is never saved on the book', async () => {
    await openPreview({ isbn: '9780441172719' });
    await addTo('Want to read');
    expect(addBook.mock.calls[0][0]).not.toHaveProperty('isbn');
  });

  test('no page count is fine on Want to read, and typed in for Reading now', async () => {
    await openPreview({ totalPages: null });
    expect(screen.getByText(/Only Reading now asks for it/)).toBeTruthy();
    await addTo('Reading now');
    expect(addBook).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('AddBook', {
      title: 'Found 1',
      author: 'Someone',
      cover: 'data:image/jpeg;base64,1',
      olWork: 'OL1W',
      status: 'reading',
      lookedUp: true,
    });
    await addTo('Want to read');
    expect(addBook).toHaveBeenCalledWith(
      expect.objectContaining({ totalPages: 0, status: 'want' }),
    );
  });

  test('once added it says where, and opens your copy', async () => {
    addBook.mockImplementation(async input => {
      useLibrary.setState({ books: [mine('new', input)] });
      return { ok: true, id: 'new' };
    });
    await openPreview();
    await addTo('Want to read');
    expect(screen.getByText('Added to Want to read')).toBeTruthy();
    expect(screen.queryByText('Add to my shelf')).toBeNull();
    await press('Open my copy');
    expect(navigate).toHaveBeenCalledWith('Book', { id: 'new' });
  });

  test('a description that failed can be asked for again; none shows nothing', async () => {
    description.mockRejectedValueOnce(new LookupError('server', 'down'));
    await openPreview();
    description.mockResolvedValueOnce(null);
    await press('Try again');
    expect(screen.queryByText('About this book')).toBeNull();
  });
});
