// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { LibraryBook } from '../../src/domain/library';
import { BookTiles } from '../../src/features/log/BookTiles';

const book: LibraryBook = {
  id: 'b1',
  isbn: '9780441172719',
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 600,
  binding: 'oxblood',
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: Date.UTC(2026, 10, 2, 12),
  rating: 4.5,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
};

const sunday = { id: 'c1', name: 'Sunday Readers', binding: 'moss' as const };
const owls = { id: 'c2', name: 'Night Owls', binding: 'plum' as const };

const tiles = (over: Partial<React.ComponentProps<typeof BookTiles>> = {}) =>
  render(
    <BookTiles
      book={book}
      page={150}
      progress={0.25}
      binding="oxblood"
      details={undefined}
      sharedWith={[]}
      lastRead={{ kind: 'days', days: 3 }}
      timeZone="UTC"
      {...over}
    />,
  );

test('closed, only the title, the author and the page line show; View more opens the 2×2 bento first', async () => {
  await tiles({ sharedWith: [sunday, owls] });
  expect(screen.getByRole('header', { name: 'Dune' })).toBeTruthy();
  expect(screen.getByText('Frank Herbert')).toBeTruthy();
  expect(screen.getByLabelText('Page 150 of 600')).toBeTruthy();
  expect(screen.queryAllByTestId('bento-tile')).toHaveLength(0);
  await act(() => fireEvent.press(screen.getByLabelText('View more')));
  expect(screen.getAllByTestId('bento-tile')).toHaveLength(4);
  expect(screen.getByText('3 days ago')).toBeTruthy();
  expect(screen.getByText('Details not fetched')).toBeTruthy();
  expect(screen.getByText(/2 Nov|Nov 2/)).toBeTruthy();
});

test('counts in shows a small badge for each circle, which opens it', async () => {
  const onOpenCircle = jest.fn();
  await tiles({ sharedWith: [sunday, owls], onOpenCircle, open: true });
  expect(screen.getByText('SR')).toBeTruthy();
  expect(screen.getByText('NO')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByLabelText('Night Owls')));
  expect(onOpenCircle).toHaveBeenCalledWith('c2');
});

test('last read says not yet for a book with no sessions', async () => {
  await tiles({ lastRead: { kind: 'never' }, open: true });
  expect(screen.getByText('Not yet')).toBeTruthy();
});

test('counts in reads only this phone when no circle reads it', async () => {
  await tiles({ open: true });
  expect(screen.getByText('Only this phone')).toBeTruthy();
});

test('a book with no page count says so under its title', async () => {
  await tiles({ book: { ...book, totalPages: 0 } });
  expect(screen.getByText('Page count not known yet')).toBeTruthy();
});

test('View more names the circles and ends with the history', async () => {
  await tiles({
    sharedWith: [sunday, owls],
    history: <Text>Pages 30–58</Text>,
  });
  expect(screen.queryByText('Pages 30–58')).toBeNull();
  await act(() => fireEvent.press(screen.getByLabelText('View more')));
  expect(screen.getByText('Sunday Readers, Night Owls')).toBeTruthy();
  expect(screen.getByText('Pages 30–58')).toBeTruthy();
});

test('View more can be opened from outside, as a swipe up does', async () => {
  const onExpand = jest.fn();
  await tiles({ expanded: true, onExpand, history: <Text>Pages 30–58</Text> });
  expect(screen.getByText('Pages 30–58')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByLabelText('View less')));
  expect(onExpand).toHaveBeenCalledWith(false);
});

test('View more shows the rating, ISBN, subjects and the description, three lines first', async () => {
  await tiles({
    details: {
      publisher: 'Chilton Books',
      published: '1965',
      subjects: ['Science fiction', 'Deserts'],
      description: 'A desert planet.',
      fetchedAt: 1,
    },
  });
  expect(screen.queryByText('Chilton Books, 1965')).toBeNull();
  await act(() => fireEvent.press(screen.getByLabelText('View more')));
  expect(screen.getByText('Chilton Books, 1965')).toBeTruthy();
  expect(screen.getByText('4.5 stars')).toBeTruthy();
  expect(screen.getByText('9780441172719')).toBeTruthy();
  expect(screen.getByText('Science fiction · Deserts')).toBeTruthy();
  expect(screen.getByText('A desert planet.').props.numberOfLines).toBe(3);
  await act(() => fireEvent.press(screen.getByText('Read all')));
  expect(
    screen.getByText('A desert planet.').props.numberOfLines,
  ).toBeUndefined();
  await act(() => fireEvent.press(screen.getByLabelText('View less')));
  expect(screen.queryByText('4.5 stars')).toBeNull();
});

test('a long publisher keeps to two lines on Log, so the bento stays even', async () => {
  await tiles({
    details: {
      publisher: 'Sterling Publishing Co., Inc.',
      published: '1813',
      subjects: [],
      description: null,
      fetchedAt: 1,
    } as never,
    open: true,
  });
  expect(
    screen.getByText('Sterling Publishing Co., Inc., 1813').props.numberOfLines,
  ).toBe(2);
});
