// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { NO_NOTES } from '../../src/domain/sessionNotes';
import { ReadingStats } from '../../src/features/me/ReadingStats';
import { meStats } from '../../src/domain/meStats';
import { useLibrary } from '../../src/stores/library';
import type { LibrarySession } from '../../src/stores/library';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

/** Today's `hour` o'clock on this phone, `daysAgo` days back. */
function ended(daysAgo: number, hour: number): number {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date.getTime();
}

let nextId = 0;
const session = (
  pages: number,
  minutes: number,
  endedAt: number,
  source: 'timer' | 'manual' = 'timer',
): LibrarySession => ({
  id: `s${nextId++}`,
  bookId: 'a',
  startPage: 0,
  endPage: pages,
  minutes,
  endedAt,
  source,
  notes: NO_NOTES,
});

const show = (sessions: LibrarySession[]) => {
  useLibrary.setState({ sessions });
  return render(
    <ReadingStats stats={meStats([], [], sessions, Date.now(), 'UTC')} />,
  );
};

test('says when you read, how long you sit and how fast you go', async () => {
  // Three timed evenings of 30 minutes on the same weekday, at 40 pages an hour.
  await show([7, 14, 21].map(days => session(20, 30, ended(days, 22))));
  const weekday = new Date(ended(7, 22)).toLocaleDateString('en', {
    weekday: 'long',
  });
  expect(screen.getByText('The last 12 weeks')).toBeTruthy();
  expect(screen.getByText(`You read most on ${weekday}s`)).toBeTruthy();
  expect(
    screen.getByText(/^Mostly .*9:00.* to .*10:00|^Mostly 21:00 to 22:00/),
  ).toBeTruthy();
  expect(screen.getByLabelText('Usual session: 30 min')).toBeTruthy();
  expect(screen.getByLabelText('Longest session: 30 min')).toBeTruthy();
  expect(
    screen.getByLabelText('Medium sessions, 20 to 45 min: 40 pages an hour'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Long sessions, over 45 min: Not enough yet'),
  ).toBeTruthy();
});

test('each chart is spoken as one summary', async () => {
  await show([7, 14, 21].map(days => session(20, 30, ended(days, 22))));
  expect(screen.getByLabelText(/^Minutes read by day: Monday /)).toBeTruthy();
  expect(
    screen.getByLabelText(/^Minutes read by hour: .*90 minutes$/),
  ).toBeTruthy();
});

test('with nothing read, every part says so', async () => {
  await show([]);
  // Days, hours, the two sessions and the three lengths.
  expect(screen.getAllByText('Not enough yet')).toHaveLength(7);
  expect(screen.queryByLabelText(/^Minutes read by/)).toBeNull();
});

test('typed sessions fill the days but not the hours or Depth', async () => {
  await show([1, 2, 3].map(days => session(20, 30, ended(days, 22), 'manual')));
  expect(screen.getByLabelText(/^Minutes read by day/)).toBeTruthy();
  expect(screen.queryByLabelText(/^Minutes read by hour/)).toBeNull();
  expect(screen.getByLabelText('Usual session: Not enough yet')).toBeTruthy();
});

test('one minute is spoken as one', async () => {
  // One of the three starts at 21:59.
  await show([
    session(9, 11, ended(7, 22) + 10 * 60_000),
    session(9, 10, ended(14, 22) + 10 * 60_000),
    session(9, 10, ended(21, 22) + 10 * 60_000),
  ]);
  expect(
    screen.getAllByLabelText(/^Minutes read by hour: .* 1 minute, /).length,
  ).toBeGreaterThan(0);
});

test('this year and overall shows the four numbers that were tiles on Me', async () => {
  await render(
    <ReadingStats
      stats={{
        ...meStats([], [], [], 0, 'UTC'),
        pagesThisYear: 84,
        avgRating: 4.5,
        reviews: 3,
        busiestMonth: 'December',
      }}
    />,
  );
  expect(screen.getByLabelText('Pages this year: 84')).toBeTruthy();
  expect(screen.getByLabelText('Busiest month: December')).toBeTruthy();
  expect(
    screen.getByLabelText('Average rating, all time: 4.5 stars'),
  ).toBeTruthy();
  expect(screen.getByLabelText('Reviews written, all time: 3')).toBeTruthy();
});
