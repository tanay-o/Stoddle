// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { triggerPattern } from 'react-native-haptic-feedback';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LibraryBook } from '../../src/domain/library';
import { TIER_NAMES, rollTier } from '../../src/domain/unlocks';
import { CoverPullScreen } from '../../src/features/log/CoverPullScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useBloom } from '../../src/stores/bloom';
import { useLibrary } from '../../src/stores/library';
import { useUnlocks } from '../../src/stores/unlocks';
import { swipeBack } from '../../test-support/swipeBack';

const book: LibraryBook = {
  id: 'r1',
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 412,
  binding: 'oxblood',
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
};

const goBack = jest.fn();
let editBook: jest.Mock;

const wait = (ms: number) =>
  act(() => new Promise<void>(done => setTimeout(done, ms)));

async function renderPull() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <CoverPullScreen
          navigation={{ goBack, navigate: jest.fn() } as any}
          route={{ params: { id: 'r1', from: null } } as any}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  // The card flies to the middle, then fans into the posters.
  await wait(450);
}

/** Sets the book's editions, every cover on the phone unless `onPhone` names some. */
function withEditions(
  list: { editionKey: string; coverId: number; year: number | null }[],
  onPhone: number[] = list.map(e => e.coverId),
) {
  useUnlocks.setState({
    editions: { r1: list },
    ahead: { downloaded: onPhone, missing: [], ready: { r1: onPhone } },
  });
}

const unlockWith = (result: object) => {
  const unlock = jest.fn(async () => result as never);
  useUnlocks.setState({ unlock });
  return unlock;
};

/** Taps the poster in the middle: the first one, as the row opens. */
const pickFirst = () =>
  act(() => fireEvent.press(screen.getAllByLabelText(/^Poster 1\./)[0]!));

beforeEach(() => {
  jest.clearAllMocks();
  useUnlocks.getState().reset();
  useBloom.setState({ balance: 40 });
  useAppearance.setState({ internet: 'always', celebrations: true });
  editBook = jest.fn(async () => ({ ok: true }));
  useLibrary.setState({
    books: [book],
    covers: { r1: 'data:image/jpeg;base64,/9j/MINE' },
    reads: [],
    loaded: true,
    editBook,
  });
  useUnlocks.setState({ loaded: true, unlocks: [] });
  withEditions(
    Array.from({ length: 7 }, (_, i) => ({
      editionKey: `e${i}`,
      coverId: 10 + i,
      year: 1965 + i,
      pages: 400 + i,
      publisher: 'Penguin',
      language: 'eng',
      isbn: `978014044${String(9130 + i)}`,
    })),
  );
});

test('it offers three sealed posters and the team poster, the middle one with its year, pages and rarity', async () => {
  await renderPull();
  expect(screen.getByText('Choose a cover')).toBeTruthy();
  expect(screen.getAllByLabelText(/^Poster \d\./)).toHaveLength(3);
  expect(
    screen.getByLabelText('A cover from the Stoddle team, coming soon'),
  ).toBeTruthy();
  for (const label of ['Year', 'Pages', 'Rarity'])
    expect(screen.getByText(label)).toBeTruthy();
  // 0.11.0: three more details about the edition in the middle.
  for (const label of ['Publisher', 'Language', 'ISBN'])
    expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText('Penguin')).toBeTruthy();
  expect(screen.getByText('English')).toBeTruthy();
});

test('details an edition does not give are left out, not shown as dashes', async () => {
  withEditions([{ editionKey: 'a', coverId: 1, year: 2001 }]);
  await renderPull();
  expect(screen.getByText('Year')).toBeTruthy();
  expect(screen.queryByText('Publisher')).toBeNull();
  expect(screen.queryByText('ISBN')).toBeNull();
});

test('a book with two locked editions offers two posters', async () => {
  withEditions([
    { editionKey: 'a', coverId: 1, year: 2001 },
    { editionKey: 'b', coverId: 2, year: null },
  ]);
  await renderPull();
  expect(screen.getAllByLabelText(/^Poster \d\./)).toHaveLength(2);
});

test('only editions whose cover is on the phone are offered (2026-12-16)', async () => {
  withEditions(
    [
      { editionKey: 'a', coverId: 1, year: 2001 },
      { editionKey: 'b', coverId: 2, year: 2002 },
      { editionKey: 'c', coverId: 3, year: 2003 },
    ],
    [2],
  );
  await renderPull();
  expect(screen.getAllByLabelText(/^Poster \d\./)).toHaveLength(1);
});

test('the poster opens as the rarity it showed, with its own draw', async () => {
  const unlock = unlockWith({
    ok: true,
    tier: 'rare',
    image: 'data:image/jpeg;base64,/9j/C',
  });
  await renderPull();
  const label = screen.getAllByLabelText(/^Poster 1\./)[0]!.props
    .accessibilityLabel as string;
  const shown = /Rarity (\w+)/.exec(label)![1];
  await pickFirst();
  expect(unlock).toHaveBeenCalledWith(
    'r1',
    expect.any(Number),
    expect.any(Function),
    1,
  );
  const calls = unlock.mock.calls as unknown as [
    string,
    number,
    () => number,
  ][];
  const draw = calls[0]![2];
  expect(TIER_NAMES[rollTier(draw)]).toBe(shown);
});

test('after the reveal the cover can be admired, then Keep current leaves it off', async () => {
  unlockWith({
    ok: true,
    tier: 'legendary',
    image: 'data:image/jpeg;base64,/9j/C',
  });
  await renderPull();
  await pickFirst();
  await wait(4000);
  expect(screen.getByTestId('cover-admire')).toBeTruthy();
  expect(screen.getAllByText('Legendary').length).toBeGreaterThan(0);
  expect(jest.mocked(triggerPattern)).toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Keep the old one' })),
  );
  expect(editBook).not.toHaveBeenCalled();
  expect(goBack).toHaveBeenCalled();
});

test('Use this cover puts it on, keeping the old one', async () => {
  unlockWith({
    ok: true,
    tier: 'common',
    image: 'data:image/jpeg;base64,/9j/C',
  });
  const keepWorn = jest.fn(async () => {});
  useUnlocks.setState({ keepWorn });
  await renderPull();
  await pickFirst();
  await wait(4000);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Use this cover' })),
  );
  expect(keepWorn).toHaveBeenCalledWith(
    'r1',
    'data:image/jpeg;base64,/9j/MINE',
  );
  expect(editBook).toHaveBeenCalledWith(
    'r1',
    expect.anything(),
    'data:image/jpeg;base64,/9j/C',
  );
});

test('a cover no longer on the phone says so and stays on the posters', async () => {
  unlockWith({ ok: false, reason: 'missing' });
  await renderPull();
  await pickFirst();
  expect(
    await screen.findByText(
      "This cover isn't on your phone yet. Choose another.",
    ),
  ).toBeTruthy();
  expect(screen.getByText('Choose a cover')).toBeTruthy();
});

test('with lookups off a cover on the phone still opens: nothing is sent', async () => {
  useAppearance.setState({ internet: 'never' });
  const unlock = unlockWith({ ok: true, tier: 'rare', image: 'x' });
  await renderPull();
  await pickFirst();
  expect(unlock).toHaveBeenCalled();
});

test('the team poster cannot be opened', async () => {
  const unlock = unlockWith({ ok: true, tier: 'rare', image: 'x' });
  withEditions([]);
  await renderPull();
  // Nothing locked: no posters at all.
  expect(screen.queryByLabelText(/coming soon/)).toBeNull();
  expect(unlock).not.toHaveBeenCalled();
});

test('an opening that throws goes back to the posters and says so', async () => {
  useUnlocks.setState({
    unlock: jest.fn(async () => {
      throw new Error('disk');
    }),
  });
  await renderPull();
  await pickFirst();
  expect(screen.getByText('Choose a cover')).toBeTruthy();
  expect(screen.queryByText('Opening…')).toBeNull();
  expect(
    screen.getByText("This cover didn't open. No Bloom was spent. Try again."),
  ).toBeTruthy();
});

const back = () => screen.queryByRole('button', { name: 'Back' });
const escape = () =>
  act(() => fireEvent(screen.getByTestId('cover-pull'), 'accessibilityEscape'));

test('Back and escape leave while the posters wait to be chosen', async () => {
  await renderPull();
  expect(screen.queryByText('Close')).toBeNull();
  await act(() => fireEvent.press(back()!));
  expect(goBack).toHaveBeenCalledTimes(1);
  await escape();
  expect(goBack).toHaveBeenCalledTimes(2);
  await swipeBack('cover-pull');
  expect(goBack).toHaveBeenCalledTimes(3);
});

test('no way out while the cover is revealed; then escape keeps the current one', async () => {
  unlockWith({
    ok: true,
    tier: 'legendary',
    image: 'data:image/jpeg;base64,/9j/C',
  });
  await renderPull();
  await pickFirst();
  expect(screen.queryByTestId('cover-admire')).toBeNull();
  expect(back()).toBeNull();
  await escape();
  await swipeBack('cover-pull');
  expect(goBack).not.toHaveBeenCalled();
  await wait(4000);
  expect(screen.getByTestId('cover-admire')).toBeTruthy();
  expect(back()).toBeNull();
  await escape();
  expect(goBack).toHaveBeenCalledTimes(1);
  expect(editBook).not.toHaveBeenCalled();
});
