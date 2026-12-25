// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { PasteList } from '../../src/features/log/PasteListScreen';
import { PASTED_CONSENT } from '../../src/features/lookupConsent';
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

beforeEach(() => {
  jest.clearAllMocks();
  usePastedList.getState().clear();
  keyboardIs(false);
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

const line = () => screen.getByLabelText('Title or ISBN');
const type = (text: string) =>
  act(async () => {
    fireEvent.changeText(line(), text);
  });
/** Types a title and goes to the next line. */
async function enter(text: string) {
  await type(text);
  await act(async () => {
    fireEvent(line(), 'submitEditing', { nativeEvent: { text } });
  });
}
const tap = (label: string | RegExp) =>
  act(async () => {
    fireEvent.press(screen.getByLabelText(label));
  });
const books = () => usePastedList.getState().books;
const keyboardIs = (isVisible: boolean) =>
  jest
    .mocked(useKeyboardState)
    .mockImplementation(((pick: (state: unknown) => unknown) =>
      pick({ isVisible })) as never);

test('nothing is sent while typing; the next line looks the title up and empties', async () => {
  await render(<PasteList />);
  await type('Emma');
  expect(search).not.toHaveBeenCalled();
  await enter('Emma');
  expect(search).toHaveBeenCalledWith('Emma', '');
  expect(line().props.value).toBe('');
  expect(screen.getByLabelText('Right: Emma, Jane Austen')).toBeTruthy();
});

test('a pasted list becomes a line a book', async () => {
  await render(<PasteList />);
  await type('Emma\nPersuasion\nLost');
  expect(books().map(b => b.typed.title)).toEqual([
    'Emma',
    'Persuasion',
    'Lost',
  ]);
  expect(line().props.value).toBe('');
  expect(line().props.multiline).toBe(true);
  expect(search).toHaveBeenCalledTimes(3);
});

test('asks once for the whole list, and looks nothing up before a yes', async () => {
  useAppearance.setState({ internet: 'ask' });
  await render(<PasteList />);
  await enter('Emma');
  expect(alert.mock.calls[0][1]).toBe(PASTED_CONSENT.message);
  expect(search).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () =>
    buttons.find(b => b.text === 'Allow once')?.onPress?.(),
  );
  await enter('Persuasion');
  expect(search).toHaveBeenCalledTimes(2);
  expect(alert).toHaveBeenCalledTimes(1);
});

test('with Never, nothing is sent, and the author can be typed', async () => {
  useAppearance.setState({ internet: 'never' });
  await render(<PasteList />);
  await enter('Emma');
  expect(alert).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent(screen.getByLabelText('Author of Emma'), 'endEditing', {
      nativeEvent: { text: 'Jane Austen' },
    });
  });
  expect(search).not.toHaveBeenCalled();
  expect(books()[0]).toMatchObject({
    state: 'typed',
    typed: { author: 'Jane Austen' },
  });
  expect(screen.queryByLabelText('Author of Emma')).toBeNull();
  await press('Add 1 book');
  expect(importBooks).toHaveBeenCalled();
});

test('a tick keeps the book, a cross shows the next, and the author is the last resort', async () => {
  await render(<PasteList />);
  await enter('Emma');
  await tap('Wrong: Emma, Jane Austen');
  await tap('Wrong: Emma, Someone Else');
  expect(screen.getByText('None of those? Add the author.')).toBeTruthy();
  search.mockResolvedValue([hit('Emma', 'Emma Tennant')]);
  await act(async () => {
    fireEvent(screen.getByLabelText('Author of Emma'), 'endEditing', {
      nativeEvent: { text: 'Emma Tennant' },
    });
  });
  expect(search).toHaveBeenLastCalledWith('Emma', 'Emma Tennant');
  await tap('Right: Emma, Emma Tennant');
  await press('Add 1 book');
  expect(importBooks.mock.calls[0][0]).toMatchObject([
    { title: 'Emma', author: 'Emma Tennant' },
  ]);
});

test('Add goes to a book with no answer yet, and a title still on the line', async () => {
  await render(<PasteList />);
  await enter('Emma');
  await enter('Persuasion');
  await tap('Right: Emma, Jane Austen');
  await press('Add 1 book');
  expect(importBooks).not.toHaveBeenCalled();
  expect(screen.getByText(/Tap the tick or the cross/)).toBeTruthy();
  await tap('Right: Persuasion, Jane Austen');
  await type('Lost');
  await press('Add 2 books');
  expect(importBooks).not.toHaveBeenCalled();
  expect(books()).toHaveLength(3);
  await press('Add 3 books');
  expect(importBooks.mock.calls[0][0]).toHaveLength(3);
  expect(screen.getByText('Added 3 books')).toBeTruthy();
});

test('a long list scrolls over the line being typed, which stays out of it', async () => {
  await render(<PasteList />);
  await type(Array.from({ length: 40 }, (_, i) => `Book ${i}`).join('\n'));
  const scroller = screen.getByTestId('pasted-list');
  expect(within(scroller).queryByLabelText('Title or ISBN')).toBeNull();
  // It gives way to the line and the keyboard, never the other way round.
  expect(StyleSheet.flatten(scroller.props.style)).toMatchObject({
    flexGrow: 0,
    flexShrink: 1,
  });
  expect(StyleSheet.flatten(line().props.style).flexShrink).toBe(0);
});

test('with the keyboard up the buttons make room; an empty line puts it away', async () => {
  keyboardIs(true);
  const { rerender } = await render(<PasteList />);
  await enter('Lost');
  expect(screen.queryByText('Add 1 book')).toBeNull();
  await enter('');
  expect(books()).toHaveLength(1);
  keyboardIs(false);
  await rerender(<PasteList onAdded={jest.fn()} />);
  expect(screen.getByText('Add 1 book')).toBeTruthy();
});

test('a Stoddle export and the same title twice say so', async () => {
  await render(<PasteList />);
  await enter('{"format":"stoddle-export"}');
  expect(screen.getByText(/This is a Stoddle export/)).toBeTruthy();
  await enter('Emma');
  expect(screen.queryByText(/This is a Stoddle export/)).toBeNull();
  await enter('Emma');
  expect(screen.getByText(/in your list already/)).toBeTruthy();
});

test('an answered book gets its own shelf, another match, or is left out', async () => {
  await render(<PasteList />);
  await type('Emma\nPersuasion');
  await tap('Right: Emma, Jane Austen');
  await tap('Right: Persuasion, Jane Austen');
  await press('Emma');
  await press('Finished');
  await press('Persuasion');
  await press('Leave it out');
  expect(screen.getByText('Left out')).toBeTruthy();
  await press('Emma');
  await press('Choose another match');
  expect(
    screen.getByRole('button', { name: 'Emma', selected: true }),
  ).toBeTruthy();
  await press(/Someone Else/);
  await press('Add 1 book');
  expect(importBooks.mock.calls[0][0]).toMatchObject([
    { title: 'Emma', author: 'Someone Else', status: 'finished' },
  ]);
});

test('a list left before is still there', async () => {
  usePastedList.getState().enter('Emma');
  await render(<PasteList />);
  expect(search).toHaveBeenCalledWith('Emma', '');
  expect(screen.getByLabelText('Right: Emma, Jane Austen')).toBeTruthy();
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
    usePastedList.getState().enter('Emma');
    useLibrary.setState({ books: [here] as never, joinEditions });
    await usePastedList.getState().find();
    await render(<PasteList />);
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
  usePastedList.getState().enter('Emma');
  await usePastedList.getState().find();
  await render(<PasteList />);
  await tap('Right: Emma, Jane Austen');
  await press('Add 1 book');
  expect(screen.getByText(/Nothing was added/)).toBeTruthy();
  expect(screen.getByText('Emma')).toBeTruthy();
});
