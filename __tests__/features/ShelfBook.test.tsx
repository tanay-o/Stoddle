// SPDX-License-Identifier: AGPL-3.0-or-later
/** From your shelf in the circle forms, its picker, and the questions before linking (1.1). */
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import type { LibraryBook } from '../../src/domain/library';
import { AddCircleBookScreen } from '../../src/features/circle/AddCircleBookScreen';
import { PickShelfBookScreen } from '../../src/features/circle/PickShelfBookScreen';
import { CreateCircleScreen } from '../../src/features/home/CreateCircleScreen';
import { useCircle } from '../../src/stores/circle';
import { useCircles } from '../../src/stores/circles';
import { useLibrary } from '../../src/stores/library';
import { isoFromDate } from '../../src/ui/format';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const book = (patch: Partial<LibraryBook>): LibraryBook => ({
  id: 'b1',
  isbn: '9780441172719',
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 600,
  binding: null,
  status: 'want',
  addedAt: 0,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  ...patch,
});

const navigation = {
  replace: jest.fn(),
  navigate: jest.fn(),
  setParams: jest.fn(),
  popTo: jest.fn(),
  goBack: jest.fn(),
  setOptions: jest.fn(),
  getParent: () => undefined,
} as any;
let createCircle: jest.Mock;
let addBook: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  createCircle = jest.fn(async () => ({ ok: true, id: 'c1' }));
  addBook = jest.fn(async () => ({ ok: true, id: 'x' }));
  useCircles.setState({ createCircle, openCircle: jest.fn() } as any);
  useCircle.setState({
    circleId: 'c1',
    name: 'Readers',
    books: [],
    addBook,
  } as any);
  useLibrary.setState({
    books: [book({})],
    links: [],
    covers: {},
    sessions: [],
  });
});

const type = (label: string, text: string) =>
  act(() => fireEvent.changeText(screen.getByPlaceholderText(label), text));
const press = (name: string) =>
  act(() => fireEvent.press(screen.getByRole('button', { name })));
/** iOS's sheet runs a choice once it is gone, after a second at most. */
const soon = (check: () => void) => waitFor(check, { timeout: 3000 });

/** Opens Create circle, with a book back from the picker, its name and finish date filled in. */
async function createForm(shelfBookId?: string) {
  await render(
    <CreateCircleScreen
      navigation={navigation}
      route={{ params: { shelfBookId } } as any}
    />,
  );
  await type('Thursday book club', 'Readers');
  // Opening the finish date chooses the day it starts on.
  await act(() => fireEvent.press(screen.getByText('Finish by')));
}

test('a picked book fills the form and is the one the circle reads', async () => {
  await createForm('b1');
  expect(navigation.setParams).toHaveBeenCalledWith({ shelfBookId: undefined });
  expect(screen.getByDisplayValue('Frank Herbert')).toBeTruthy();
  expect(screen.getByDisplayValue('600')).toBeTruthy();
  await press('Create circle');
  expect(createCircle.mock.calls[0][0]).toMatchObject({
    title: 'Dune',
    isbn: '978-0-441-17271-9',
    totalPages: 600,
    libraryBookId: 'b1',
  });
});

test('the same book typed in is the one on the shelf, without asking', async () => {
  await createForm();
  await type('Title', 'dune');
  await type('Or its publisher, or none', 'Frank Herbert');
  await type('320', '600');
  await press('Create circle');
  expect(createCircle.mock.calls[0][0]).toMatchObject({ libraryBookId: 'b1' });
});

test.each([
  ['Use my copy', 'b1'],
  ['Add as a new book', null],
])('another page count asks: %s', async (choice, libraryBookId) => {
  await createForm();
  await type('Title', 'Dune');
  await type('Or its publisher, or none', 'Frank Herbert');
  await type('320', '412');
  await press('Create circle');
  expect(createCircle).not.toHaveBeenCalled();
  expect(screen.getByText('Is this the book on your shelf?')).toBeTruthy();
  await press(choice);
  await soon(() =>
    expect(createCircle.mock.calls[0][0]).toMatchObject({ libraryBookId }),
  );
});

test('Cancel makes no circle', async () => {
  useLibrary.setState({ books: [book({ status: 'finished' })] });
  await createForm('b1');
  await press('Create circle');
  expect(screen.getByText('Reading it again?')).toBeTruthy();
  await press('Cancel');
  expect(createCircle).not.toHaveBeenCalled();
});

test('your copy with another page count, finished: both questions, one after the other', async () => {
  useLibrary.setState({ books: [book({ status: 'finished' })] });
  await createForm();
  await type('Title', 'Dune');
  await type('Or its publisher, or none', 'Frank Herbert');
  await type('320', '412');
  await press('Create circle');
  await press('Use my copy');
  await soon(() => expect(screen.getByText('Reading it again?')).toBeTruthy());
  await press('Leave it on Finished');
  await soon(() =>
    expect(createCircle.mock.calls[0][0]).toMatchObject({
      libraryBookId: 'b1',
      keepPile: true,
    }),
  );
});

test('a changed title is another book, no longer the one picked', async () => {
  await createForm('b1');
  await act(() =>
    fireEvent.changeText(screen.getByDisplayValue('Dune'), 'Dune Messiah'),
  );
  expect(screen.queryByText('Type a book in instead')).toBeNull();
});

test('adding a finished book to a circle asks about a re-read only once the circle starts it', async () => {
  useLibrary.setState({ books: [book({ status: 'finished' })] });
  await render(
    <AddCircleBookScreen
      navigation={navigation}
      route={{ params: { shelfBookId: 'b1' } } as any}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Finish by')));
  await press('Add book');
  expect(addBook).not.toHaveBeenCalled();
  await press('Read it again');
  await soon(() =>
    expect(addBook.mock.calls[0][0]).toMatchObject({
      libraryBookId: 'b1',
      startDate: isoFromDate(new Date()),
    }),
  );
});

test('the picker searches the shelf, leaves out what the circle reads, and returns the book', async () => {
  useLibrary.setState({
    books: [
      book({}),
      book({ id: 'b2', title: 'Emma', author: 'Jane Austen' }),
      book({ id: 'b3', title: 'Piranesi', author: 'Susanna Clarke' }),
    ],
    links: [{ bookId: 'b3', circleId: 'c1', circleBookId: 'main' }],
  });
  await render(
    <PickShelfBookScreen
      navigation={navigation}
      route={{ params: { returnTo: 'AddCircleBook', circleId: 'c1' } } as any}
    />,
  );
  expect(screen.queryByText('Piranesi')).toBeNull();
  await type('Search by title or author', 'austen');
  expect(screen.queryByText('Dune')).toBeNull();
  await act(() => fireEvent.press(screen.getByText('Emma')));
  expect(navigation.popTo).toHaveBeenCalledWith(
    'AddCircleBook',
    { shelfBookId: 'b2' },
    { merge: true },
  );
});
