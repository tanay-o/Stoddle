// SPDX-License-Identifier: AGPL-3.0-or-later
/** The photos of your copy's sides (1.2, F27). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { BookCopy } from '../../src/domain/bookCopy';
import type { LibraryBook } from '../../src/domain/library';
import { EditCopy } from '../../src/features/log/EditCopy';
import { photographCopy } from '../../src/features/scan/openBookPhoto';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useLibrary } from '../../src/stores/library';

jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographCopy: jest.fn(),
}));

const FRONT = 'data:image/jpeg;base64,/9j/FRONT';
const setSide = jest.fn(async () => {});
const setStory = jest.fn(async () => {});
const photograph = jest.mocked(photographCopy);

const dune: LibraryBook = {
  id: 'b1',
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 544,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 1,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: true,
};
const copy = (over: Partial<BookCopy> = {}): BookCopy => ({
  bookId: 'b1',
  front: FRONT,
  frontSource: 'guess',
  spine: null,
  back: null,
  cameFrom: null,
  condition: null,
  updatedAt: 1,
  ...over,
});

/** As Edit book has it: with the book as it is now. */
function Copy() {
  const book = useLibrary(state => state.books.find(b => b.id === 'b1'));
  return book ? <EditCopy book={book} /> : null;
}

async function open(over: Partial<BookCopy> = {}) {
  useBookCopies.setState({ copies: { b1: copy(over) } });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <Copy />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
}
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
/** A sheet's choice runs once the sheet has gone. */
const settle = () => act(() => new Promise<void>(d => setTimeout(d, 400)));

beforeEach(() => {
  jest.clearAllMocks();
  photograph.mockReset();
  photograph.mockResolvedValue();
  useLibrary.setState({ books: [dune], covers: { b1: FRONT } });
  useBookCopies.setState({
    copies: {},
    load: jest.fn(async () => {}),
    setSide,
    setStory,
  });
});

test('a copy just marked as owned has a guessed front and two sides to photograph', async () => {
  await open();
  expect(screen.getByLabelText("Front, Stoddle's best guess")).toBeTruthy();
  expect(screen.getByLabelText('Spine, not photographed yet')).toBeTruthy();
  expect(screen.getByLabelText('Back, not photographed yet')).toBeTruthy();
});

test('Photograph my copy goes round the sides still missing, and keeps each', async () => {
  await open();
  await press('Photograph my copy');
  const request = photograph.mock.calls[0]![0];
  expect(request).toMatchObject({
    source: 'camera',
    take: ['front', 'spine', 'back'],
    have: { front: FRONT },
    pages: 544,
  });
  await request.onPhoto('spine', 'data:new-spine');
  expect(setSide).toHaveBeenCalledWith('b1', 'spine', 'data:new-spine');
});

test('a photographed front is not asked for again', async () => {
  await open({ frontSource: 'photo' });
  await press('Photograph my copy');
  expect(photograph.mock.calls[0]![0].take).toEqual(['spine', 'back']);
});

test('one side is retaken from the photo library', async () => {
  await open({ back: 'data:old' });
  await press('Back, photographed');
  await press('Choose a photo');
  await settle();
  expect(photograph.mock.calls[0]![0]).toMatchObject({
    source: 'library',
    take: ['back'],
  });
});

test('a refused library says what to do', async () => {
  photograph.mockRejectedValueOnce({ code: 'E_NO_LIBRARY_PERMISSION' });
  await open();
  await press('Photograph my copy');
  expect(
    screen.getByText('To choose a photo, allow photos in Settings.'),
  ).toBeTruthy();
});

test('its condition is here too, and shows what it is', async () => {
  useBookCopies.setState({ setStory });
  await open({ condition: 'good' });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Condition, Good' }));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Not set' }));
  });
  expect(setStory).toHaveBeenCalledWith('b1', { condition: null });
});

test('a book you don’t own has only the switch', async () => {
  const setOwned = jest.fn(async () => {});
  useLibrary.setState({ books: [{ ...dune, owned: false }], setOwned });
  await open();
  expect(screen.queryByLabelText(/^Front/)).toBeNull();
  expect(screen.queryByText('Condition')).toBeNull();
  await act(async () => {
    fireEvent(screen.getByLabelText('I own this copy'), 'valueChange', true);
  });
  expect(setOwned).toHaveBeenCalledWith('b1', true);
});
