// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { triggerPattern } from 'react-native-haptic-feedback';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LibraryBook } from '../../src/domain/library';
import { CoverPullScreen } from '../../src/features/log/CoverPullScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useBloom } from '../../src/stores/bloom';
import { useEditionCovers } from '../../src/stores/editionCovers';
import { useLibrary } from '../../src/stores/library';
import { useUnlocks } from '../../src/stores/unlocks';
import { pictureOf } from '../../test-support/pictures';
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

const MINE = 'data:image/jpeg;base64,/9j/MINE';
const NEW = 'data:image/jpeg;base64,/9j/C';
const goBack = jest.fn();
const dispatch = jest.fn();
let leaving: ((event: object) => void) | undefined;
let editBook: jest.Mock;
let findMore: jest.Mock;

const wait = (ms: number) =>
  act(() => new Promise<void>(done => setTimeout(done, ms)));

async function open() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <CoverPullScreen
          navigation={
            {
              goBack,
              dispatch,
              navigate: jest.fn(),
              addListener: (_: string, run: typeof leaving) => {
                leaving = run;
                return () => {};
              },
            } as any
          }
          route={{ params: { id: 'r1', from: null } } as any}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
}
/** The cover has flown in and one is found. */
const found = () => wait(600);
/** A tap peels it all the way, and it leaves. */
const peel = async () => {
  await act(() =>
    fireEvent(screen.getByTestId('peeling-cover'), 'accessibilityTap'),
  );
  await wait(1700);
};
const button = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => act(() => fireEvent.press(button(name)!));

/** The book's editions, and which of their covers are on the phone. */
function withEditions(onPhone: number[]) {
  useUnlocks.setState({
    editions: {
      r1: [10, 11, 12].map(coverId => ({
        editionKey: `e${coverId}`,
        coverId,
        year: 1955 + coverId,
        pages: 390 + coverId,
        publisher: 'Penguin',
      })),
    },
    ahead: { downloaded: onPhone, missing: [], ready: { r1: onPhone } },
  });
}

const unlockWith = (result: object) => {
  const unlock = jest.fn(async () => result as never);
  useUnlocks.setState({ unlock });
  return unlock;
};

beforeEach(() => {
  jest.clearAllMocks();
  useUnlocks.getState().reset();
  useBloom.setState({ balance: 40 });
  useAppearance.setState({ internet: 'always', celebrations: true });
  editBook = jest.fn(async () => ({ ok: true }));
  findMore = jest.fn(async () => 'done');
  useEditionCovers.setState({ finding: {}, findMore });
  useLibrary.setState({
    books: [book],
    covers: { r1: MINE },
    reads: [],
    loaded: true,
    editBook,
    refresh: jest.fn(async () => {}),
  });
  useUnlocks.setState({
    loaded: true,
    unlocks: [],
    pictureOf: jest.fn(async () => NEW),
    keepWorn: jest.fn(async () => {}),
  });
  withEditions([11]);
});

test('a cover on the phone is the one to open: no choice, and nothing is downloaded', async () => {
  const unlock = unlockWith({ ok: true, image: NEW });
  await open();
  expect(screen.getByText('Finding a cover')).toBeTruthy();
  expect(screen.getByLabelText('You have 40 Bloom')).toBeTruthy();
  await found();
  expect(screen.getByText('Peel the corner')).toBeTruthy();
  expect(findMore).not.toHaveBeenCalled();
  // Seeing the corner costs nothing.
  expect(unlock).not.toHaveBeenCalled();
});

test('with none on the phone one is downloaded first', async () => {
  withEditions([]);
  let came: (result: 'done') => void = () => {};
  findMore.mockImplementation(
    () =>
      new Promise(done => {
        came = done;
      }),
  );
  await open();
  await found();
  expect(findMore).toHaveBeenCalledWith('r1');
  expect(screen.getByText('Finding a cover')).toBeTruthy();
  await act(async () => {
    withEditions([10]);
    came('done');
  });
  expect(screen.getByText('Peel the corner')).toBeTruthy();
});

test('peeled off, it is paid for once, on the read it was opened on, and says what it is', async () => {
  const unlock = unlockWith({ ok: true, image: NEW });
  await open();
  await found();
  await peel();
  expect(unlock).toHaveBeenCalledTimes(1);
  expect(unlock).toHaveBeenCalledWith('r1', 11, 1);
  expect(screen.getByText('Your new cover')).toBeTruthy();
  expect(screen.getByText('1966 · Penguin · 401 pages')).toBeTruthy();
  expect(jest.mocked(triggerPattern)).toHaveBeenCalled();
});

test('Keep the old one leaves it off the book', async () => {
  unlockWith({ ok: true, image: NEW });
  await open();
  await found();
  await peel();
  await press('Keep the old one');
  expect(editBook).not.toHaveBeenCalled();
  expect(goBack).toHaveBeenCalled();
});

test('Use this cover puts it on, keeping the old one', async () => {
  unlockWith({ ok: true, image: NEW });
  await open();
  await found();
  await peel();
  await press('Use this cover');
  expect(useUnlocks.getState().keepWorn).toHaveBeenCalledWith('r1', MINE);
  expect(editBook).toHaveBeenCalledWith('r1', expect.anything(), NEW);
  expect(goBack).toHaveBeenCalled();
});

test('a new cover of another shape hides under the old one, and grows to its own once it is off', async () => {
  const [old, square] = [pictureOf(60, 100), pictureOf(100, 100)];
  useLibrary.setState({ covers: { r1: old } });
  useUnlocks.setState({ pictureOf: jest.fn(async () => square) });
  unlockWith({ ok: true, image: square });
  const seen = () => {
    const style = StyleSheet.flatten(
      screen.getByTestId('new-cover', { includeHiddenElements: true }).props
        .style as ViewStyle,
    );
    const { scale } = Object.assign({}, ...(style?.transform as object[])) as {
      scale: number;
    };
    return { width: 224 * scale, height: 224 * scale };
  };
  await open();
  await found();
  await wait(100);
  const under = StyleSheet.flatten(
    screen.getByTestId('peeling-cover').props.style as ViewStyle,
  );
  expect(seen().width).toBeLessThanOrEqual((under?.width as number) + 0.01);
  const before = seen().width;
  await peel();
  await wait(600);
  expect(seen().width).toBeGreaterThan(before);
});

test('a drag pulls the corner: it pays at the first pull, and comes off when let go far across', async () => {
  const unlock = unlockWith({ ok: true, image: NEW });
  await open();
  await found();
  const drag = (x: number, y: number) =>
    act(async () =>
      fireGestureHandler(getByGestureTestId('peel'), [
        { state: State.BEGAN, translationX: 0, translationY: 0 },
        { state: State.ACTIVE, translationX: -10, translationY: -10 },
        { translationX: x, translationY: y },
        { state: State.END, translationX: x, translationY: y },
      ]),
    );
  // Let go early it lies down again, and is still there to peel.
  await drag(-20, -20);
  await wait(900);
  expect(screen.getByTestId('peeling-cover')).toBeTruthy();
  await drag(-200, -200);
  await wait(900);
  expect(screen.getByText('Your new cover')).toBeTruthy();
  expect(unlock).toHaveBeenCalledTimes(1);
});

test.each([
  ['offline', "You're offline. Try again when you're back online."],
  ['busy', 'Open Library is busy. Try again in a few minutes.'],
  ['failed', "Open Library didn't answer."],
])(
  'a cover that does not load (%s) says why, and can be tried again',
  async (result, why) => {
    withEditions([]);
    findMore.mockResolvedValue(result);
    const unlock = unlockWith({ ok: true, image: NEW });
    await open();
    await found();
    expect(screen.getByText('The cover didn’t load')).toBeTruthy();
    expect(screen.getByText(`${why} No Bloom was spent.`)).toBeTruthy();
    withEditions([12]);
    await press('Try again');
    await found();
    expect(screen.getByText('Peel the corner')).toBeTruthy();
    expect(unlock).not.toHaveBeenCalled();
  },
);

test('with no covers left it says so, with nothing to try again', async () => {
  withEditions([]);
  findMore.mockResolvedValue('none');
  await open();
  await found();
  expect(screen.getByText('No more covers')).toBeTruthy();
  expect(button('Try again')).toBeNull();
  await press('Done');
  expect(goBack).toHaveBeenCalled();
});

test.each([
  ['is short of Bloom', { ok: false, reason: 'short' }],
  ['throws', null],
])('an opening that %s stays closed and spends nothing', async (_, result) => {
  if (result) unlockWith(result);
  else
    useUnlocks.setState({
      unlock: jest.fn(async () => {
        throw new Error('disk');
      }),
    });
  await open();
  await found();
  await act(() =>
    fireEvent(screen.getByTestId('peeling-cover'), 'accessibilityTap'),
  );
  expect(screen.getByText('The cover didn’t open')).toBeTruthy();
  expect(screen.getByText(/No Bloom was spent\.$/)).toBeTruthy();
  expect(screen.getByTestId('old-cover')).toBeTruthy();
});

test('Back, escape and a swipe from the edge all leave, once the page has gone', async () => {
  await open();
  await press('Back');
  expect(goBack).toHaveBeenCalledTimes(1);
  await act(() =>
    fireEvent(screen.getByTestId('cover-pull'), 'accessibilityEscape'),
  );
  expect(goBack).toHaveBeenCalledTimes(2);
  await swipeBack('cover-pull');
  expect(goBack).toHaveBeenCalledTimes(3);
  const preventDefault = jest.fn();
  await act(async () =>
    leaving!({ preventDefault, data: { action: { type: 'GO_BACK' } } }),
  );
  expect(preventDefault).toHaveBeenCalled();
  await wait(700);
  expect(dispatch).toHaveBeenCalledWith({ type: 'GO_BACK' });
});
