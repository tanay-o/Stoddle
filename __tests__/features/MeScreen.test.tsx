// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { MeScreen } from '../../src/features/me/MeScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useBloom } from '../../src/stores/bloom';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useLists } from '../../src/stores/lists';
import type { LibraryBook } from '../../src/domain/library';
import { WithGems } from '../../test-support/pageGems';

jest.mock('../../src/stores/demo', () => ({
  demoAdded: jest.fn(async () => false),
  addDemoCircles: jest.fn(async () => {}),
}));

jest.mock('../../src/features/me/MyCodeSheet', () => ({
  MyCodeSheet: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigate = jest.fn();
const setOptions = jest.fn();
const parentNavigate = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({
    name: 'Ada',
    address: 'off1test',
    about: 'Slow reader, loves Russian novels',
    picture: 'initials',
    symbol: null,
    colour: null,
    photo: null,
  } as never);
  useBloom.setState({ balance: 145, loaded: true });
  useAppearance.setState({ internet: 'ask' });
  useLibrary.setState({
    books: [
      book('a', { status: 'reading' }),
      book('b', {
        status: 'finished',
        rating: 4.5,
        review: 'Wonderful',
        finishedAt: Date.now(),
      }),
      book('c', { status: 'want' }),
    ],
    reads: [],
    sessions: [],
    covers: {},
  });
  useLists.setState({
    lists: [{ id: 'l1', name: 'Summer', createdAt: 1, position: 0 }],
    members: { l1: ['a', 'c'] },
  });
});

function book(id: string, over: Partial<LibraryBook> = {}): LibraryBook {
  return {
    id,
    isbn: null,
    title: `Book ${id}`,
    author: 'Someone',
    totalPages: 300,
    binding: 'oxblood',
    status: 'want',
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
  };
}

async function renderMe() {
  await render(
    <WithGems>
      <MeScreen
        navigation={
          {
            navigate,
            setOptions,
            getParent: () => ({ navigate: parentNavigate }),
          } as never
        }
        route={{} as never}
      />
    </WithGems>,
  );
  await act(() => new Promise<void>(done => setTimeout(done, 0)));
}

test('Settings and Your code are Me’s gems (0.12.0)', async () => {
  await renderMe();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Settings' })),
  );
  expect(navigate).toHaveBeenLastCalledWith('Settings');
  expect(screen.getByRole('button', { name: 'Your code' })).toBeTruthy();
});

test('the picture is large in the middle, and a tap changes it', async () => {
  await renderMe();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Change picture' })),
  );
  expect(navigate).toHaveBeenLastCalledWith('Picture');
});

test('the name is edited right there and saved when done', async () => {
  const rename = jest.fn(async () => true);
  useIdentity.setState({ rename } as never);
  await renderMe();
  const field = screen.getByLabelText('Your name');
  expect(field.props.value).toBe('Ada');
  await act(() => fireEvent.changeText(field, 'Ada L.'));
  await act(() => fireEvent(field, 'blur'));
  expect(rename).toHaveBeenCalledWith('Ada L.');
});

test('a name left as it was is not saved again', async () => {
  const rename = jest.fn(async () => true);
  useIdentity.setState({ rename } as never);
  await renderMe();
  await act(() => fireEvent(screen.getByLabelText('Your name'), 'blur'));
  expect(rename).not.toHaveBeenCalled();
});

test('the About line, the Bloom chip and the three numbers', async () => {
  await renderMe();
  expect(screen.getByText('Slow reader, loves Russian novels')).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: '145 Bloom' })),
  );
  expect(navigate).toHaveBeenLastCalledWith('Bloom');
  expect(
    screen.getByLabelText(/^3 Books, 1 Finished this year, 1 Reading now/),
  ).toBeTruthy();
});

test('the three numbers open Reading stats (1.1)', async () => {
  await renderMe();
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', {
        name: '3 Books, 1 Finished this year, 1 Reading now. Reading stats',
      }),
    ),
  );
  expect(navigate).toHaveBeenLastCalledWith('ReadingStats');
});

test('the shelf wheel shows the five piles and your lists; a tap opens a shelf in place (0.11.0)', async () => {
  await renderMe();
  for (const label of [
    'Reading now, 1 book',
    'Reading next, 0 books',
    'Want to read, 1 book',
    'Finished, 1 book',
    "Didn't finish, 0 books",
    'Summer, 2 books',
    'New list',
  ])
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
  // The first stop sits in the middle: a tap opens it in place, under the wheel.
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Reading now, 1 book' }),
    ),
  );
  // It opens once the fan has been measured, so its covers can leave from there.
  expect(await screen.findByTestId('open-shelf-Reading now')).toBeTruthy();
  // It takes the wheel's place: the wheel below keeps only the shelves not opened.
  expect(
    screen.queryByRole('button', { name: 'Reading now, 1 book' }),
  ).toBeNull();
  expect(parentNavigate).not.toHaveBeenCalled();
  // Its book opens the book view; See all opens the shelf in Log.
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Book a' })),
  );
  expect(parentNavigate).toHaveBeenCalledWith('Log', {
    screen: 'Book',
    params: { id: 'a' },
    initial: false,
  });
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: 'See all of Reading now' }),
    ),
  );
  expect(parentNavigate).toHaveBeenCalledWith('Log', {
    screen: 'Pile',
    params: { status: 'reading' },
    initial: false,
  });
  // × closes it, and it goes back on the wheel.
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Close Reading now' })),
  );
  expect(screen.queryByTestId('open-shelf-Reading now')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Reading now, 1 book' }),
  ).toBeTruthy();
});

test('your reading: reviews and average rating; Favourites offers your top rated (0.11.0)', async () => {
  await renderMe();
  expect(screen.getByLabelText('Reviews written: 1')).toBeTruthy();
  expect(screen.getByText('4.5')).toBeTruthy();
  expect(screen.getByText('Favourites')).toBeTruthy();
  expect(screen.getByText('Use my top rated')).toBeTruthy();
});

test('with no About, the line invites you to add one', async () => {
  useIdentity.setState({ about: '' });
  await renderMe();
  expect(screen.getByText('Add a line about you')).toBeTruthy();
});

test('the card shows my symbol, or my photo on this phone', async () => {
  useIdentity.setState({ symbol: 'moon', colour: 'moss', picture: 'symbol' });
  await renderMe();
  expect(
    screen.getByTestId('avatar-symbol-moon', { includeHiddenElements: true }),
  ).toBeTruthy();
});

test('with a photo as the picture, the card shows the photo', async () => {
  useIdentity.setState({
    symbol: 'moon',
    picture: 'photo',
    photo: 'data:image/jpeg;base64,AAAA',
  });
  await renderMe();
  expect(
    screen.getByTestId('avatar-photo', { includeHiddenElements: true }),
  ).toBeTruthy();
});

/** The walkthroughs' memory with the basics seen, ready for a first visit. */
function walkthroughsReady() {
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ ...NEW_MEMORY, seen: ['basics'], loaded: true });
}

afterEach(() => {
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ loaded: false });
});

test('opening Me after basics starts me', async () => {
  walkthroughsReady();
  await renderMe();
  expect(useWalkthroughs.getState().active).toBe('me');
});
