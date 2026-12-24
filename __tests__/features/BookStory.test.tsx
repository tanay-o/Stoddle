// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  GestureHandlerRootView,
  State,
} from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import type { BookRead, LibraryBook } from '../../src/domain/library';
import type { NotedSession } from '../../src/domain/readingStats';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import type { SessionNotes } from '../../src/domain/sessionNotes';
import { BookStoryCard } from '../../src/features/log/BookStory';
import { formatDate, isoFromDate } from '../../src/ui/format';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 16, 12).getTime();
beforeAll(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterAll(() => jest.restoreAllMocks());

const day = (daysAgo: number) =>
  formatDate(isoFromDate(new Date(NOW - daysAgo * DAY)), false);

const book = (over: Partial<LibraryBook> = {}): LibraryBook => ({
  id: 'b1',
  isbn: null,
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 400,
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

const session = (
  startPage: number,
  endPage: number,
  daysAgo: number,
  notes: Partial<SessionNotes> = {},
): NotedSession => ({
  id: `s${endPage}`,
  startPage,
  endPage,
  minutes: 50,
  endedAt: NOW - daysAgo * DAY,
  source: 'timer',
  notes: { ...NO_NOTES, ...notes },
});

const THREE = [
  session(0, 35, 10, { feeling: 'calm' }),
  session(35, 70, 4, { quote: 'A growing good' }),
  session(70, 105, 2, { feeling: 'gripped' }),
];

async function show(
  sessions: NotedSession[],
  over: Partial<LibraryBook> = {},
  reads: BookRead[] = [],
) {
  await render(
    <GestureHandlerRootView>
      <BookStoryCard
        book={book(over)}
        sessions={sessions}
        quotes={[]}
        reads={reads}
        timeZone={Intl.DateTimeFormat().resolvedOptions().timeZone}
      />
    </GestureHandlerRootView>,
  );
  const plot = screen.queryByTestId('story-plot');
  if (plot)
    await act(() =>
      fireEvent(plot, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 140 } },
      }),
    );
}

const chart = () => screen.getByRole('adjustable');

test('starts on the latest sitting, with how it felt', async () => {
  await show(THREE);
  expect(screen.getByText("This book's story")).toBeTruthy();
  expect(
    screen.getByText(`${day(2)} · pages 70–105 · 50 min · Gripped`),
  ).toBeTruthy();
});

test('says when you may finish', async () => {
  await show(THREE);
  // 70 pages in the last week, 35 the one before: 295 left is 30 to 59 days.
  expect(
    screen.getByText(
      // One year, said once.
      `At this pace, you'd finish between ${formatDate('2027-01-15', false)} and ${formatDate(
        '2027-02-13',
      )}.`,
    ),
  ).toBeTruthy();
});

test('a screen reader steps through the sittings, quotes too', async () => {
  await show(THREE);
  expect(chart().props.accessibilityLabel).toBe(
    `This book's story: 3 sessions since ${day(10)}, page 105 of 400`,
  );
  const step = (actionName: string) =>
    act(() =>
      fireEvent(chart(), 'accessibilityAction', { nativeEvent: { actionName } }),
    );
  await step('decrement');
  expect(
    screen.getByText(`${day(4)} · pages 35–70 · 50 min`),
  ).toBeTruthy();
  expect(screen.getByText('“A growing good”')).toBeTruthy();
  expect(chart().props.accessibilityValue.text).toContain('A growing good');
  await step('decrement');
  await step('decrement');
  expect(screen.getByText(/pages 0–35/)).toBeTruthy();
  await step('increment');
  expect(screen.getByText(/pages 35–70/)).toBeTruthy();
});

test('sliding along the line picks the sitting under the finger', async () => {
  await show(THREE);
  await act(() =>
    fireGestureHandler(getByGestureTestId('story-slide'), [
      { state: State.BEGAN, x: 290 },
      { state: State.ACTIVE, x: 150 },
      { state: State.ACTIVE, x: 2 },
      { state: State.END, x: 2 },
    ]),
  );
  expect(screen.getByText(/pages 0–35/)).toBeTruthy();
});

test('the marks are explained only when there are any', async () => {
  await show(THREE);
  expect(screen.getByText('How it felt')).toBeTruthy();
  expect(screen.getByText('Quote')).toBeTruthy();
});

test('no marks, no key', async () => {
  await show([session(0, 35, 10), session(35, 70, 4)]);
  expect(screen.queryByText('How it felt')).toBeNull();
  expect(screen.queryByText('Quote')).toBeNull();
});

test('one session is not enough yet', async () => {
  await show(THREE.slice(0, 1));
  expect(screen.getByText('Not enough yet')).toBeTruthy();
  expect(screen.queryByRole('adjustable')).toBeNull();
});

test('no sessions, no story', async () => {
  await show([]);
  expect(screen.queryByText("This book's story")).toBeNull();
});

test('a finished book says nothing about finishing', async () => {
  await show(THREE, { status: 'finished', finishedAt: NOW });
  expect(screen.queryByText(/You may finish/)).toBeNull();
});
