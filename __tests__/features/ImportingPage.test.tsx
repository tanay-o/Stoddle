// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { BookStatus, LibraryBook } from '../../src/domain/library';
import { ImportingPage, LEAVE_MS } from '../../src/features/log/ImportingPage';
import { MoreCoversLine } from '../../src/features/log/MoreCoversLine';
import {
  STALLED_AFTER_MS,
  moreCoversLine,
} from '../../src/features/log/importTime';
import { openShelf } from '../../src/features/navigationRef';
import { useAppearance } from '../../src/stores/appearance';
import { useImporting } from '../../src/stores/importing';
import { useLibrary } from '../../src/stores/library';
import { useSyncHealth } from '../../src/stores/syncHealth';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({ openShelf: jest.fn() }));

const book = (id: string, status: BookStatus) =>
  ({
    id,
    title: id,
    author: '',
    status,
    addedAt: 1,
    finishedAt: null,
    startedAt: null,
  } as LibraryBook);
const cover = (id: string) => `data:image/jpeg;base64,${id}`;

/** Five on Reading now, twelve to read: Shelf shows 15 of the 17. */
const books = [
  ...Array.from({ length: 5 }, (_, i) => book(`now${i}`, 'reading')),
  ...Array.from({ length: 12 }, (_, i) => book(`want${i}`, 'want')),
];
const shelfIds = () => useImporting.getState().now!.shelf;

async function come(...ids: string[]) {
  await act(async () => {
    useLibrary.setState(state => ({
      covers: {
        ...state.covers,
        ...Object.fromEntries(ids.map(id => [id, cover(id)])),
      },
    }));
  });
}

async function open() {
  await render(<ImportingPage />);
  await act(async () => {
    useImporting.getState().begin(false);
  });
  await act(async () => {
    fireEvent(
      screen.getByTestId('importing-page').children[1] as never,
      'layout',
      {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 520 } },
      },
    );
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  useAppearance.setState({ internet: 'always' });
  useSyncHealth.setState({ connection: 'unknown' });
  useLibrary.setState({
    books,
    covers: {},
    coverOutcomes: {},
    startImport: jest.fn(async () => {}),
  });
});
afterEach(async () => {
  await act(async () => {
    useImporting.setState({ now: null, open: false });
  });
  jest.useRealTimers();
});

test('only the mist at first; the way out opens once every cover Shelf shows has been tried', async () => {
  await open();
  expect(
    screen.getByTestId('wave-mist', { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(
    screen.queryByTestId('drifting-cover', { includeHiddenElements: true }),
  ).toBeNull();
  expect(screen.getByText('Getting your shelf ready')).toBeTruthy();
  expect(screen.getByText('Working out the time left…')).toBeTruthy();
  expect(screen.queryByText('Open Stoddle')).toBeNull();

  for (const id of shelfIds().slice(0, 6)) {
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await come(id);
  }
  expect(screen.getByText(/ sec left$/)).toBeTruthy();
  expect(
    screen.getByText('Getting your shelf ready. 6 of 15 covers.'),
  ).toBeTruthy();

  await come(...shelfIds());
  expect(screen.getByText('Your shelf is ready')).toBeTruthy();
  expect(screen.getByText('2 more covers still on the way.')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('Open Stoddle'));
  });
  // The books run off the screen first.
  expect(openShelf).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(LEAVE_MS);
  });
  expect(openShelf).toHaveBeenCalled();
  expect(screen.queryByTestId('importing-page')).toBeNull();
  // The rest go on.
  expect(useImporting.getState().now).not.toBeNull();
});

test("Android's Back does not leave it", async () => {
  const add = jest.spyOn(BackHandler, 'addEventListener');
  await open();
  const handler = add.mock.calls.find(
    ([name]) => name === 'hardwareBackPress',
  )![1];
  expect((handler as () => boolean)()).toBe(true);
  add.mockRestore();
});

test('nothing new for a while, or no internet: it says why and lets the reader in', async () => {
  await open();
  await act(async () => {
    jest.advanceTimersByTime(STALLED_AFTER_MS + 2000);
  });
  expect(screen.getByText(/Open Library is slow just now/)).toBeTruthy();
  expect(screen.getByText('Open Stoddle')).toBeTruthy();
  await come('now0');
  expect(screen.queryByText('Open Stoddle')).toBeNull();
  await act(async () => {
    useSyncHealth.setState({ connection: 'offline' });
  });
  expect(screen.getByText(/You're offline/)).toBeTruthy();
  expect(screen.getByText('Open Stoddle')).toBeTruthy();
});

test("Shelf's line says how many more, and opens the page again", async () => {
  await render(<MoreCoversLine />);
  expect(screen.queryByRole('button')).toBeNull();
  await act(async () => {
    useImporting.getState().begin(false);
    useImporting.getState().close();
  });
  await come(...shelfIds());
  expect(screen.getByText(/^Getting 2 more covers/)).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByRole('button'));
  });
  expect(useImporting.getState().open).toBe(true);
  // Never: nothing more is coming, so the line goes.
  await act(async () => {
    useAppearance.setState({ internet: 'never' });
  });
  expect(screen.queryByText(/more covers/)).toBeNull();
});

test('the line, in words', () => {
  expect(moreCoversLine(0, null)).toBeNull();
  expect(moreCoversLine(78, 60_000)).toBe(
    'Getting 78 more covers, about 1 min left',
  );
  expect(moreCoversLine(1, null)).toBe('Getting 1 more cover');
  expect(moreCoversLine(5, 1000, true)).toBe('5 more covers still to come');
});
