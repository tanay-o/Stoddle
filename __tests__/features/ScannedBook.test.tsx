// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { insertBook, listBooks, listCovers } from '../../src/data/library';
import { ScannedBookScreen } from '../../src/features/log/ScannedBookScreen';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useBookPhoto } from '../../src/stores/bookPhoto';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let mockPrevent: { on: boolean; run: (event: any) => void };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  usePreventRemove: (on: boolean, run: (event: any) => void) => {
    mockPrevent = { on, run };
  },
}));
jest.mock('../../src/ui/Book3D', () => ({
  Book3D: ({ children }: any) => children,
}));

const ISBN = '9780441172719';
const OTHER = '9780141439587';
const COVER = 'data:image/jpeg;base64,/9j/AAAA';
const DUNE = {
  isbn: ISBN,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 604,
  cover: COVER,
  lookedUp: true,
};
const navigation = {
  popTo: jest.fn(),
  navigate: jest.fn(),
  replace: jest.fn(),
  setOptions: jest.fn(),
  dispatch: jest.fn(),
};
const addBook = jest.fn();
const setSide = jest.fn();
const fetchDetails = jest.fn(async () => true);

async function open(over: object = {}) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ScannedBookScreen
        navigation={navigation as any}
        route={{ params: { ...DUNE, ...over } } as any}
      />
    </SafeAreaProvider>,
  );
}
/** Taps a word, and lets any menu it closes go. */
async function press(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(2000);
  });
}
/** Takes these sides on the photographing page, then closes it. */
async function take(...sides: ('front' | 'spine' | 'back')[]) {
  await act(async () => {
    const request = useBookPhoto.getState().open!;
    for (const side of sides) await request.onPhoto(side, `data:${side}`);
    useBookPhoto.getState().close();
  });
}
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

const realAdd = useLibrary.getState().addBook;
const realSide = useBookCopies.getState().setSide;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  addBook.mockResolvedValue({ ok: true, id: 'b1' });
  setSide.mockResolvedValue(undefined);
  useLibrary.setState({ books: [], covers: {}, addBook, fetchDetails });
  useBookCopies.setState({ setSide });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  useBookPhoto.setState({ open: null });
  useLibrary.setState({ books: [], covers: {}, addBook: realAdd });
  useBookCopies.setState({ setSide: realSide });
});

test('photos first, then the shelf adds the book and saves them', async () => {
  await open();
  await press('Photograph it');
  expect(useBookPhoto.getState().open).toMatchObject({
    take: ['front', 'spine', 'back'],
    skipFront: true,
    pages: 604,
  });
  await take('front', 'spine', 'back');
  expect(addBook).not.toHaveBeenCalled();
  await press('Add to my shelf');
  await press('Reading now');
  expect(addBook).toHaveBeenCalledWith({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    isbn: ISBN,
    cover: COVER,
    status: 'reading',
  });
  expect(setSide.mock.calls).toEqual([
    ['b1', 'front', 'data:front'],
    ['b1', 'spine', 'data:spine'],
    ['b1', 'back', 'data:back'],
  ]);
  expect(fetchDetails).toHaveBeenCalledWith('b1');
  expect(screen.getByText('Added to Reading now')).toBeTruthy();
});

test('a front cover scanned for its title is a photo already taken (2026-12-30)', async () => {
  await open({ front: 'data:front', cover: 'data:front' });
  await press('Add to my shelf');
  await press('Want to read');
  expect(setSide).toHaveBeenCalledWith('b1', 'front', 'data:front');
});

test('photos can be skipped, and every shelf is offered', async () => {
  await open();
  await press('Skip for now');
  for (const shelf of [
    'Reading now',
    'Reading next',
    'Want to read',
    'Finished',
    "Didn't finish",
  ])
    expect(screen.getByRole('button', { name: shelf })).toBeTruthy();
  await press('Want to read');
  expect(addBook).toHaveBeenCalledWith(
    expect.objectContaining({ status: 'want' }),
  );
  expect(setSide).not.toHaveBeenCalled();
});

test('Open the book opens its free cover, and Scan another remembers the shelf', async () => {
  await open();
  await press('Skip for now');
  await press('Reading next');
  await press('Scan another');
  expect(navigation.replace).toHaveBeenCalledWith('ScanBook', {
    lastShelf: 'next',
  });
  await press('Open the book');
  expect(navigation.popTo).toHaveBeenCalledWith('LogHome');
  expect(navigation.navigate).toHaveBeenCalledWith('Book', {
    id: 'b1',
    unlock: true,
  });
});

test('the shelf used last is ticked', async () => {
  await open({ lastShelf: 'finished' });
  await press('Skip for now');
  expect(
    screen.getByRole('button', { name: 'Finished', selected: true }),
  ).toBeTruthy();
});

test('Reading now asks for a page count that is not known', async () => {
  await open({ totalPages: 0 });
  await press('Skip for now');
  await press('Reading now');
  expect(addBook).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.changeText(screen.getByLabelText('Pages'), '612');
  });
  await press('Start reading');
  expect(addBook).toHaveBeenCalledWith(
    expect.objectContaining({ totalPages: 612, status: 'reading' }),
  );
});

test('going back asks only while photos would be lost', async () => {
  await open();
  expect(mockPrevent.on).toBe(false);
  await press('Photograph it');
  await take('spine');
  expect(mockPrevent.on).toBe(true);
  await act(async () => mockPrevent.run({ data: { action: 'back' } }));
  expect(screen.getByText('Leave without adding it?')).toBeTruthy();
  await press('Leave');
  expect(navigation.dispatch).toHaveBeenCalledWith('back');
  await press('Add to my shelf');
  await press('Finished');
  expect(mockPrevent.on).toBe(false);
});

test('a photo that does not save leaves the book, and says which', async () => {
  setSide.mockImplementation(async (_: string, side: string) => {
    if (side === 'spine') throw new Error('full');
  });
  await open();
  await press('Photograph it');
  await take('front', 'spine', 'back');
  await press('Add to my shelf');
  await press('Finished');
  expect(setSide).toHaveBeenCalledTimes(3);
  expect(screen.getByText('Added to Finished')).toBeTruthy();
  expect(screen.getByText(/Still missing: spine\./)).toBeTruthy();
});

test('a book already on the shelf says so before any photo', async () => {
  useLibrary.setState({ books: [mine({ isbn: ISBN })] });
  await open();
  expect(screen.getByText('“Dune” is already on your shelf.')).toBeTruthy();
  await press('Cancel');
  await press('Photograph it');
  expect(useBookPhoto.getState().open).toBeNull();
  expect(screen.getByText('“Dune” is already on your shelf.')).toBeTruthy();
});

test('another edition can be added as a new book', async () => {
  useLibrary.setState({ books: [mine({ isbn: OTHER })] });
  await open();
  expect(
    screen.getByText(/a different edition, with its own ISBN/),
  ).toBeTruthy();
  await press('Add as a new book');
  await press('Skip for now');
  await press('Finished');
  expect(addBook).toHaveBeenCalledTimes(1);
});

test('your copy gains the scanned ISBN, and the cover it lacked, and keeps the rest', async () => {
  jest.useRealTimers();
  const db = await migratedMemoryDb();
  jest.useFakeTimers();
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
  await open();
  await press('Use my copy');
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
  expect(navigation.navigate).toHaveBeenCalledWith('Book', { id: 'mine' });
});
