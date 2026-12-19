// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { pairKey } from '../../src/domain/circleBooks';
import type { LibraryBook } from '../../src/domain/library';
import { answersLine, DoubledBook } from '../../src/features/log/DoubledBook';
import { useCircles } from '../../src/stores/circles';
import { useDoubles } from '../../src/stores/doubles';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';

const merge = jest.fn(async () => 'a');
const keepBoth = jest.fn(async () => {});

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 412,
  binding: null,
  status: 'reading',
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

async function show(books: LibraryBook[]) {
  useLibrary.setState({ books });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <DoubledBook />
    </SafeAreaProvider>,
  );
}

/** Taps, and lets a closing sheet finish. */
async function tap(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(2000);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useDoubles.setState({ kept: new Set(), merge, keepBoth });
  useLibrary.setState({ books: [], links: [], sessions: [] });
  useLoans.setState({ loans: [] });
  useCircles.setState({ circles: [] });
});
afterEach(() => jest.useRealTimers());

test('nothing shows without a double, for a pair kept, or before that is known', async () => {
  await show([book('a'), book('b', { title: 'Emma' })]);
  expect(screen.queryByText(/on your shelf twice/)).toBeNull();
  await act(async () =>
    useLibrary.setState({ books: [book('a'), book('b')] }),
  );
  expect(screen.getByText('“Dune” is on your shelf twice')).toBeTruthy();
  await act(async () =>
    useDoubles.setState({ kept: new Set([pairKey('a', 'b')]) }),
  );
  expect(screen.queryByText(/on your shelf twice/)).toBeNull();
  await act(async () => useDoubles.setState({ kept: null }));
  expect(screen.queryByText(/on your shelf twice/)).toBeNull();
});

test('Merge merges; nothing happens before it', async () => {
  await show([book('a'), book('b')]);
  await tap('Merge the two copies');
  expect(screen.getByText('Merge the two copies?')).toBeTruthy();
  expect(merge).not.toHaveBeenCalled();
  await tap('Merge');
  expect(merge).toHaveBeenCalledWith('a', 'b', undefined);
});

test('page counts that differ are shown, with the one kept', async () => {
  await show([
    book('a', { totalPages: 400 }),
    book('b', { isbn: '9780441172719' }),
  ]);
  await tap('Merge the two copies');
  expect(screen.getByText('Are these the same book?')).toBeTruthy();
  expect(
    screen.getByText(
      /one copy has 400 pages, the other 412 pages. Merged, it has 412\./,
    ),
  ).toBeTruthy();
});

test('Keep Both is kept, and Cancel does nothing', async () => {
  await show([book('a'), book('b')]);
  await tap('Merge the two copies');
  await tap('Cancel');
  expect(keepBoth).not.toHaveBeenCalled();
  await tap('Merge the two copies');
  await tap('Keep Both');
  expect(keepBoth).toHaveBeenCalledWith('a', 'b');
  expect(merge).not.toHaveBeenCalled();
});

test('a circle that gets the merged sessions is named', async () => {
  useCircles.setState({ circles: [{ id: 'c1', name: 'Readers' }] as never });
  useLibrary.setState({
    links: [{ bookId: 'b', circleId: 'c1', circleBookId: 'main' }],
  });
  await show([book('a'), book('b')]);
  await tap('Merge the two copies');
  expect(
    screen.getByText(/The sessions from both go to Readers, without your notes/),
  ).toBeTruthy();
});

test('ratings that differ are asked about', async () => {
  await show([
    book('a', { status: 'finished', rating: 4 }),
    book('b', { status: 'finished', rating: 2, review: 'Slow' }),
  ]);
  await tap('Merge the two copies');
  await tap('Merge');
  expect(merge).not.toHaveBeenCalled();
  await tap('2 stars · “Slow”');
  expect(merge).toHaveBeenCalledWith('a', 'b', 'b');
});

test('a merge that fails says both are still here', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  merge.mockRejectedValueOnce(new Error('disk full'));
  await show([book('a'), book('b')]);
  await tap('Merge the two copies');
  await tap('Merge');
  expect(screen.getByText(/Both are still here/)).toBeTruthy();
});

test('a long review is cut on its button', () => {
  expect(answersLine({ rating: 1, review: 'x'.repeat(60) })).toBe(
    `1 star · “${'x'.repeat(40)}…”`,
  );
});
