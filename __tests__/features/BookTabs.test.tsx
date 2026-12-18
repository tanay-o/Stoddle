// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { BookWord } from '../../src/domain/words';
import { BookTabs } from '../../src/features/log/BookTabs';
import { WordsSection } from '../../src/features/log/WordsSection';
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

let restore: jest.Mock;

beforeEach(() => {
  restore = jest.fn(async () => {});
  useWords.setState({
    words: [word],
    loaded: true,
    add: jest.fn(async () => null),
    remove: jest.fn(async () => {}),
    restore,
  });
});

const show = async () =>
  await render(
    <GestureHandlerRootView>
      <BookTabs
        words={<WordsSection bookId="b1" totalPages={300} page={40} />}
        quotes={null}
        notes={[]}
        cover={null}
        noCover="No cover yet."
        onOpenSession={() => {}}
      />
    </GestureHandlerRootView>,
  );

const openTab = async (name: string) =>
  await act(() => fireEvent.press(screen.getByRole('tab', { name })));

test('a half-typed word, meaning and page survive a switch to another tab', async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText('Add a word')));
  await act(() => fireEvent.changeText(screen.getByLabelText('Word'), 'kanly'));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Meaning'), 'a feud'),
  );
  await act(() => fireEvent.changeText(screen.getByLabelText('Page'), '88'));
  await openTab('Quotes');
  expect(screen.queryByLabelText('Word')).toBeNull();
  await openTab('Words');
  expect(screen.getByLabelText('Word').props.value).toBe('kanly');
  expect(screen.getByLabelText('Meaning').props.value).toBe('a feud');
  expect(screen.getByLabelText('Page').props.value).toBe('88');
});

test("a deleted word's Undo survives a switch to another tab", async () => {
  await show();
  await act(() => fireEvent.press(screen.getByText('sietch')));
  await act(() => fireEvent.press(screen.getAllByText('Delete').at(-1)!));
  await openTab('Notes');
  await openTab('Words');
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Undo deleting sietch' }),
    ),
  );
  expect(restore).toHaveBeenCalledWith(word);
});
