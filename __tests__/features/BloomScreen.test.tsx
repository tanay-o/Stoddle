// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';

import { BloomScreen } from '../../src/features/me/BloomScreen';
import { BloomListScreen } from '../../src/features/me/bloom/BloomListScreen';
import { balance } from '../../src/domain/bloom';
import type { BloomRow } from '../../src/domain/bloom';
import { addDays, localDate } from '../../src/domain/week';
import { useBloom } from '../../src/stores/bloom';
import { useLibrary } from '../../src/stores/library';
import { useUnlocks } from '../../src/stores/unlocks';
import { swipeBack } from '../../test-support/swipeBack';

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const NOW = Date.now();
const today = localDate(NOW, tz);

const row = (
  over: Partial<BloomRow> & Pick<BloomRow, 'key' | 'kind'>,
): BloomRow => ({
  amount: 1,
  ref: null,
  day: today,
  createdAt: NOW,
  ...over,
});

function setRows(rows: BloomRow[]) {
  useBloom.setState({ rows, balance: balance(rows), loaded: true });
}

beforeEach(() => {
  useUnlocks.setState({
    unlocks: [
      {
        bookId: 'b2',
        coverId: 7,
        tier: 'rare',
        readNumber: 1,
        unlockedAt: 1,
        image: 'x',
      },
    ],
  });
  useLibrary.setState({
    books: [
      { id: 'b1', title: 'Middlemarch' },
      { id: 'b2', title: 'Emma' },
    ] as never,
  });
});

const navigate = jest.fn();
const goBack = jest.fn();
const render_ = () =>
  render(
    <BloomScreen navigation={{ navigate, goBack } as any} route={{} as any} />,
  );
const renderList = (list: 'history' | 'earn') =>
  render(
    <BloomListScreen
      navigation={{ goBack } as any}
      route={{ params: { list } } as any}
    />,
  );

const FOOTER = "Bloom stays on this phone. It can't be bought, sent or traded.";

const earnings = (count: number, day = today) =>
  Array.from({ length: count }, (_, i) =>
    row({ key: `${day}:${i}`, kind: 'chat', createdAt: NOW - i * 1000, day }),
  );

beforeEach(() => {
  navigate.mockClear();
  goBack.mockClear();
});

test.each([
  ['the Bloom page', () => render_()],
  ['History', () => renderList('history')],
  ['Ways to earn', () => renderList('earn')],
])('%s draws its own way back', async (_name, show) => {
  setRows([]);
  await show();
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(goBack).toHaveBeenCalledTimes(1);
  await act(async () =>
    fireEvent(screen.getByTestId('bloom-page'), 'accessibilityEscape'),
  );
  expect(goBack).toHaveBeenCalledTimes(2);
});

test('the balance, what it opens and the footer sit over the moving sky', async () => {
  setRows([
    row({ key: 'welcome', kind: 'welcome', amount: 50 }),
    row({ key: 'open:x', kind: 'open', amount: 2 }),
  ]);
  await render_();
  // The number counts up to the balance.
  await act(() => new Promise<void>(done => setTimeout(done, 700)));
  expect(screen.getByText('52')).toBeTruthy();
  expect(screen.getByLabelText('52 Bloom')).toBeTruthy();
  expect(screen.getByText(/Open a new cover for 20 Bloom\./)).toBeTruthy();
  expect(screen.getByText(FOOTER)).toBeTruthy();
  expect(
    screen.getByTestId('bloom-sky', { includeHiddenElements: true }),
  ).toBeTruthy();
});

test('it says how much everyday Bloom is left today', async () => {
  setRows(earnings(4));
  await render_();
  expect(screen.getByText('36 of 40 everyday Bloom left today')).toBeTruthy();
});

test('recent history shows four rows, with View more for the rest', async () => {
  setRows(earnings(6));
  await render_();
  expect(screen.getAllByTestId('history-row')).toHaveLength(4);
  await act(async () =>
    fireEvent.press(screen.getByRole('button', { name: 'Show more history' })),
  );
  expect(navigate).toHaveBeenCalledWith('BloomList', { list: 'history' });
});

test('with four rows there is nothing more to view', async () => {
  setRows(earnings(4));
  await render_();
  expect(screen.getAllByTestId('history-row')).toHaveLength(4);
  expect(
    screen.queryByRole('button', { name: 'Show more history' }),
  ).toBeNull();
});

test('an empty ledger says so', async () => {
  setRows([]);
  await render_();
  expect(
    screen.getByText('Nothing yet. Read a little and it starts to grow.'),
  ).toBeTruthy();
});

test('the four ways that pay most, with View more for the rest', async () => {
  setRows([]);
  await render_();
  const ways = screen.getAllByTestId('way-row');
  expect(ways).toHaveLength(4);
  expect(within(ways[0]!).getByText('Finishing a book')).toBeTruthy();
  expect(within(ways[0]!).getByText('+30')).toBeTruthy();
  expect(
    within(ways[1]!).getByText("Photographing a book's front, spine and back"),
  ).toBeTruthy();
  expect(within(ways[1]!).getByText('+20')).toBeTruthy();
  await act(async () =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Show more ways to earn' }),
    ),
  );
  expect(navigate).toHaveBeenCalledWith('BloomList', { list: 'earn' });
});

test('recent history has the newest row first, worded by kind', async () => {
  setRows([
    row({
      key: 'read:b1:1:scan',
      kind: 'reading',
      amount: 10,
      ref: 'b1',
      createdAt: NOW - 3 * 3_600_000,
    }),
    row({
      key: 'unlock:b2:7',
      kind: 'unlock',
      amount: -20,
      ref: 'b2',
      createdAt: NOW - 60_000,
    }),
  ]);
  await render_();
  const lines = screen.getAllByTestId('history-row');
  expect(lines).toHaveLength(2);
  expect(screen.getByText('−20 Opened a cover of Emma')).toBeTruthy();
  expect(screen.getByText('+10 Started Middlemarch')).toBeTruthy();
  expect(within(lines[0]!).getByText(/Emma/)).toBeTruthy();
  expect(within(lines[1]!).getByText(/Middlemarch/)).toBeTruthy();
  expect(screen.getByText('3 hr ago')).toBeTruthy();
});

test('history names the book you photographed', async () => {
  setRows([row({ key: 'photos:b2', kind: 'photos', amount: 20, ref: 'b2' })]);
  await render_();
  expect(screen.getByText('+20 Photographed Emma')).toBeTruthy();
});

test('the history page has every row, day by day', async () => {
  setRows([...earnings(40), ...earnings(20, addDays(today, -1))]);
  await renderList('history');
  expect(screen.getByRole('header', { name: 'History' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Yesterday' })).toBeTruthy();
  expect(screen.getAllByTestId('history-row')).toHaveLength(60);
});

test('the ways page shows how many everyday actions are left today', async () => {
  setRows(earnings(4));
  await renderList('earn');
  expect(screen.getByRole('header', { name: 'Reading' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Every day' })).toBeTruthy();
  expect(screen.getByText('Finishing a book')).toBeTruthy();
  expect(screen.getByText('+30')).toBeTruthy();
  expect(screen.getByText('Chat messages: 6 of 10 today')).toBeTruthy();
  expect(
    screen.getByText('Saving a reading session: 3 of 3 today'),
  ).toBeTruthy();
  expect(
    screen.getByText('Everyday things: 36 of 40 Bloom left today'),
  ).toBeTruthy();
});

test('rows from another day leave today whole', async () => {
  setRows(earnings(1, '2000-01-01'));
  await renderList('earn');
  expect(screen.getByText('Chat messages: 10 of 10 today')).toBeTruthy();
});

test('a swipe in from the left edge goes back when Bloom opened over a book', async () => {
  setRows([]);
  await render(
    <BloomScreen
      navigation={{ navigate, goBack } as any}
      route={{} as any}
      over
    />,
  );
  await swipeBack('bloom-page');
  expect(goBack).toHaveBeenCalledTimes(1);
  await render(
    <BloomListScreen
      navigation={{ goBack } as any}
      route={{ params: { list: 'history' } } as any}
      over
    />,
  );
  await swipeBack('bloom-page');
  expect(goBack).toHaveBeenCalledTimes(2);
});

test('in Me it leaves the swipe to the stack, so it goes back once', async () => {
  setRows([]);
  await render_();
  await swipeBack('bloom-page');
  expect(goBack).not.toHaveBeenCalled();
});
