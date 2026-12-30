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
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  expect(screen.getAllByTestId('bento-tile')).toHaveLength(4);
  expect(screen.getByText('3 days ago')).toBeTruthy();
  expect(screen.getByText('Not looked up yet')).toBeTruthy();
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
  expect(screen.getByText('No page count yet')).toBeTruthy();
});

test('View more names the circles and ends with the history', async () => {
  await tiles({
    sharedWith: [sunday, owls],
    history: <Text>Pages 30–58</Text>,
  });
  expect(screen.queryByText('Pages 30–58')).toBeNull();
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  expect(screen.getByText('Sunday Readers, Night Owls')).toBeTruthy();
  expect(screen.getByText('Pages 30–58')).toBeTruthy();
});

test('View more can be opened from outside, as a swipe up does', async () => {
  const onExpand = jest.fn();
  await tiles({ expanded: true, onExpand, history: <Text>Pages 30–58</Text> });
  expect(screen.getByText('Pages 30–58')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByTestId('details-arrow')));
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
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  expect(screen.getByText('Chilton Books, 1965')).toBeTruthy();
  expect(screen.getByText('4.5 stars')).toBeTruthy();
  expect(screen.getByText('9780441172719')).toBeTruthy();
  // Its genre in Stoddle's own words, and what is left as subjects.
  expect(screen.getByText('Genre')).toBeTruthy();
  expect(screen.getByText('Sci-fi')).toBeTruthy();
  expect(screen.getByLabelText('Deserts')).toBeTruthy();
  expect(screen.queryByText(/Science fiction/)).toBeNull();
  expect(screen.getByText('A desert planet.').props.numberOfLines).toBe(3);
  await act(() => fireEvent.press(screen.getByText('Read all')));
  expect(
    screen.getByText('A desert planet.').props.numberOfLines,
  ).toBeUndefined();
  await act(() => fireEvent.press(screen.getByTestId('details-arrow')));
  expect(screen.queryByText('4.5 stars')).toBeNull();
});

test.each([
  ['on Log', { open: true }],
  ['in the book view', { always: true }],
])('a long publisher is shown in full %s', async (_, where) => {
  const publisher =
    'The Society for the Publication of Very Long Names of Publishers and Their Sons, Inc.';
  await tiles({
    details: {
      publisher,
      published: '1813',
      subjects: [],
      description: null,
      fetchedAt: 1,
    } as never,
    ...where,
  });
  expect(
    screen.getByText(`${publisher}, 1813`).props.numberOfLines,
  ).toBeUndefined();
});

test('open, the arrow that was tapped stays and closes it, and so does one at the end', async () => {
  await tiles({ history: <Text>Pages 30–58</Text> });
  const arrow = () => screen.getByTestId('details-arrow');
  expect(screen.queryByTestId('details-arrow-end')).toBeNull();
  for (const close of ['details-arrow', 'details-arrow-end']) {
    await act(() => fireEvent.press(arrow()));
    expect(arrow().props.accessibilityLabel).toBe('Show less');
    // Before the details, where it was; the other comes after them.
    const drawn = JSON.stringify(screen.toJSON());
    const at = (what: string) => drawn.indexOf(what);
    expect(at('"details-arrow"')).toBeLessThan(at('bento-tile'));
    expect(at('"details-arrow-end"')).toBeGreaterThan(at('Pages 30–58'));
    await act(() => fireEvent.press(screen.getByTestId(close)));
    expect(screen.queryByText('Pages 30–58')).toBeNull();
    expect(arrow().props.accessibilityLabel).toBe('Show more');
  }
});

const known = {
  publisher: 'Chilton',
  published: '1976',
  subjects: [],
  description: null,
  fetchedAt: 1,
};
const facts = {
  publisher: 'Ace',
  year: '1987',
  language: 'eng',
  format: 'Paperback',
  size: { height: 17.5, width: 10.6, thickness: 2.9 },
  translator: null,
  originalTitle: null,
};

test('your edition, its format and the series show once they are known', async () => {
  await tiles({
    always: true,
    details: { ...known, series: { name: 'Dune', number: '3' }, edition: facts },
  });
  expect(screen.getByText('Dune\nBook 3')).toBeTruthy();
  expect(screen.getByText('Ace, 1987\nEnglish')).toBeTruthy();
  expect(screen.getByText('Paperback\n17.5 × 10.6 cm')).toBeTruthy();
  expect(screen.getByText('First published')).toBeTruthy();
  expect(screen.getByText('1976')).toBeTruthy();
  expect(screen.queryByText('Original title')).toBeNull();
});

test('an edition nothing is known about leaves the work’s publisher, and no blank tiles', async () => {
  await tiles({ always: true, details: { ...known, series: null } });
  expect(screen.getByText('Published')).toBeTruthy();
  expect(screen.getByText('Chilton, 1976')).toBeTruthy();
  for (const label of ['Series', 'Format', 'Original title', 'First published'])
    expect(screen.queryByText(label)).toBeNull();
});

test('details from another library say which, and the day they were read', async () => {
  await tiles({
    always: true,
    details: {
      ...known,
      fetchedAt: Date.UTC(2026, 11, 30, 12),
      edition: { ...facts, source: 'bnf' },
    },
  });
  expect(
    screen.getByText(
      'Details from the National Library of France, 30 December 2026.',
    ),
  ).toBeTruthy();
});
