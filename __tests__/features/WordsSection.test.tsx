// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { BookWord } from '../../src/domain/words';
import { WordsSection } from '../../src/features/log/WordsSection';
import { canDefine, define, searchWeb } from '../../src/native/dictionary';
import { useWords } from '../../src/stores/words';

jest.mock('../../src/native/dictionary', () => ({
  canDefine: jest.fn(async () => false),
  define: jest.fn(async () => false),
  searchWeb: jest.fn(async () => {}),
}));

const word: BookWord = {
  id: 'w1',
  bookId: 'b1',
  word: 'sietch',
  meaning: 'a cave community',
  page: 12,
  createdAt: 1,
};

let add: jest.Mock;
let remove: jest.Mock;
let restore: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  add = jest.fn(async () => null);
  remove = jest.fn(async () => {});
  restore = jest.fn(async () => {});
  useWords.setState({ words: [word], loaded: true, add, remove, restore });
});

const show = async (page: number | null = 40) =>
  await render(
    <GestureHandlerRootView>
      <WordsSection bookId="b1" totalPages={300} page={page} />
    </GestureHandlerRootView>,
  );

test("lists the book's words with their meaning and page", async () => {
  await show();
  expect(screen.getByText('sietch')).toBeTruthy();
  expect(screen.getByText('a cave community')).toBeTruthy();
  expect(screen.getByText('p. 12')).toBeTruthy();
});

test('adding a word starts on the page you are on', async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText('Add a word')));
  expect(screen.getByLabelText('Page').props.value).toBe('40');
  await act(() => fireEvent.changeText(screen.getByLabelText('Word'), 'kanly'));
  await act(() => fireEvent.press(screen.getByText('Add word')));
  expect(add).toHaveBeenCalledWith(
    'b1',
    { word: 'kanly', meaning: null, page: 40 },
    300,
  );
  await waitFor(() =>
    expect(screen.getByLabelText('Word').props.value).toBe(''),
  );
});

test('a refused word says why', async () => {
  add.mockResolvedValueOnce('PAGE_OUT_OF_RANGE');
  await show();
  await act(() => fireEvent.press(screen.getByText('Add a word')));
  await act(() => fireEvent.changeText(screen.getByLabelText('Word'), 'kanly'));
  await act(() => fireEvent.changeText(screen.getByLabelText('Page'), '999'));
  await act(() => fireEvent.press(screen.getByText('Add word')));
  expect(
    await screen.findByText('The page needs to be from 1 to 300.'),
  ).toBeTruthy();
});

test('the phone dictionary when it knows the word, else a web search', async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText('Add a word')));
  await act(() => fireEvent.changeText(screen.getByLabelText('Word'), 'kanly'));
  await act(() => fireEvent.press(screen.getByText('Search the web')));
  expect(searchWeb).toHaveBeenCalledWith('kanly');

  (canDefine as jest.Mock).mockResolvedValue(true);
  (define as jest.Mock).mockResolvedValue(true);
  await act(() => fireEvent.changeText(screen.getByLabelText('Word'), 'ghola'));
  const lookUp = await screen.findByText('Look up');
  await act(() => fireEvent.press(lookUp));
  expect(define).toHaveBeenCalledWith('ghola');
});

test('tapping a word offers Look up, Search the web and Delete; Delete can be undone', async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText('sietch')));
  for (const item of ['Look up', 'Search the web', 'Cancel'])
    expect(screen.getByText(item)).toBeTruthy();
  // The sheet's Delete, drawn after the swipe's own.
  await act(() => fireEvent.press(screen.getAllByText('Delete').at(-1)!));
  expect(remove).toHaveBeenCalledWith('w1');
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Undo deleting sietch' }),
    ),
  );
  expect(restore).toHaveBeenCalledWith(word);
});

test('a long list shows three, and the arrow the rest; deleting keeps three', async () => {
  const many = [1, 2, 3, 4, 5].map(n => ({
    ...word,
    id: `w${n}`,
    word: `word${n}`,
  }));
  useWords.setState({ words: many });
  await show();
  expect(screen.queryByText('word4')).toBeNull();
  await act(() => useWords.setState({ words: many.slice(1) }));
  expect(screen.getByText('word4')).toBeTruthy();
  expect(screen.queryByText('word5')).toBeNull();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Show all words' })),
  );
  expect(screen.getByText('word5')).toBeTruthy();
});
