// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { MeScreen } from '../../src/features/me/MeScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useBloom } from '../../src/stores/bloom';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useLists } from '../../src/stores/lists';
import { useFriends } from '../../src/stores/friends';
import { useProfiles } from '../../src/stores/profiles';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { isoFromDate } from '../../src/ui/format';
import type { LibraryBook } from '../../src/domain/library';
import { WithGems } from '../../test-support/pageGems';

jest.mock('../../src/stores/demo', () => ({
  useDemo: { getState: () => ({}) },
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
    <GestureHandlerRootView>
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
      </WithGems>
    </GestureHandlerRootView>,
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

test('a tap on the picture changes it', async () => {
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

/** Sessions that end at noon, `daysAgo` days back. */
const read = (bookId: string, daysAgo: number, pages: number, minutes = 30) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(12, 0, 0, 0);
  return {
    id: `${bookId}${daysAgo}`,
    bookId,
    startPage: 0,
    endPage: pages,
    minutes,
    endedAt: date.getTime(),
    source: 'timer' as const,
    notes: NO_NOTES,
  };
};
const iso = (daysAgo: number) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return isoFromDate(date);
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) =>
  act(() => fireEvent.press(button(name)));

describe('the calendar, the stats and the current reads (1.1)', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2026, 11, 19, 18),
      doNotFake: ['setTimeout', 'setImmediate', 'queueMicrotask', 'nextTick'],
    });
    useLibrary.setState({
      sessions: [
        read('a', 0, 40),
        read('b', 0, 12, 20),
        read('a', 1, 10),
        read('a', 30, 5),
      ],
    });
  });
  afterEach(() => jest.useRealTimers());

  test('today starts open with each book read; a tap on one opens it', async () => {
    await renderMe();
    expect(screen.getByLabelText('Streak: 2 days')).toBeTruthy();
    expect(
      screen.getByTestId(`day-${iso(0)}`).props.accessibilityLabel,
    ).toMatch(/, today, 50 min read$/);
    expect(button('Book b, 12 pages, 20 min')).toBeTruthy();
    await press('Book a, 40 pages, 30 min');
    expect(parentNavigate).toHaveBeenCalledWith('Log', {
      screen: 'Book',
      params: { id: 'a' },
      initial: false,
    });
  });

  test('a tap on a day shows it, and again hides it; a day ahead does nothing', async () => {
    await renderMe();
    const tap = (daysAgo: number) =>
      act(() => fireEvent.press(screen.getByTestId(`day-${iso(daysAgo)}`)));
    await tap(2);
    expect(screen.getByText('No reading that day.')).toBeTruthy();
    await act(() =>
      fireEvent.press(
        screen.getByTestId(`day-${iso(-1)}`, { includeHiddenElements: true }),
      ),
    );
    expect(screen.getByText('No reading that day.')).toBeTruthy();
    await tap(2);
    expect(screen.queryByText('No reading that day.')).toBeNull();
  });

  test('the arrows stop at this month and at the first one with reading', async () => {
    await renderMe();
    expect(button('Later month')).toBeDisabled();
    await press('Earlier month');
    expect(screen.getByTestId(`day-${iso(30)}`)).toBeTruthy();
    expect(button('Earlier month')).toBeDisabled();
    await press('Later month');
    expect(screen.getByTestId(`day-${iso(0)}`)).toBeTruthy();
  });

  test('with nothing read, the month is there and no day is open', async () => {
    useLibrary.setState({ books: [], sessions: [] });
    await renderMe();
    expect(screen.getByLabelText('Streak: 0 days')).toBeTruthy();
    expect(screen.queryByText('No reading that day.')).toBeNull();
    expect(screen.queryByText('Current reads')).toBeNull();
  });

  test('View more stats opens them in place, and closes them', async () => {
    await renderMe();
    expect(screen.queryByText('Rhythm')).toBeNull();
    await press('Show more stats');
    expect(screen.getByText('Rhythm')).toBeTruthy();
    expect(screen.getByLabelText('Reviews written, all time: 1')).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    await press('Show fewer stats');
    expect(screen.queryByText('Rhythm')).toBeNull();
  });

  test('current reads show how far you are and open the book', async () => {
    await renderMe();
    await press('Book a, page 40 of 300');
    expect(parentNavigate).toHaveBeenCalledWith(
      'Log',
      expect.objectContaining({ params: { id: 'a' } }),
    );
  });
});

describe('the edit button (1.1)', () => {
  const setMain = jest.fn(async () => {});
  const setActive = jest.fn(async () => {});
  const profile = (id: string, label: string) => ({
    id,
    label,
    name: 'Ada',
    handle: id,
    symbol: 'owl',
    colour: 'plum',
    interests: [],
    favourites: [],
  });
  const before = useProfiles.getState();
  beforeEach(() => {
    useProfiles.setState({
      profiles: [profile('p1', 'Personal'), profile('p2', 'Gym')],
      activeId: 'p1',
      setMain,
      setActive,
    } as never);
    useFriends.setState({ reviewDue: 0 } as never);
  });
  afterEach(() => useProfiles.setState(before));

  test('choosing a profile makes it the default', async () => {
    await renderMe();
    expect(screen.queryByText('Friends')).toBeNull();
    await act(async () => fireEvent.press(button('Edit profile')));
    expect(await screen.findByText('Default profile')).toBeTruthy();
    expect(screen.getByText('What others see')).toBeTruthy();
    expect(screen.getByText('Friends')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Gym')));
    expect(setMain).toHaveBeenCalledWith('p2');
    await press('Done');
    await waitFor(() =>
      expect(screen.queryByText('Default profile')).toBeNull(),
    );
  });

  test('the default, while another is shown, is switched to', async () => {
    useProfiles.setState({ activeId: 'p2' });
    await renderMe();
    await act(async () => fireEvent.press(button('Edit profile')));
    await screen.findByText('Default profile');
    await act(async () =>
      fireEvent.press(screen.getByRole('radio', { name: 'Personal' })),
    );
    expect(setActive).toHaveBeenCalledWith('p1');
    expect(setMain).not.toHaveBeenCalled();
  });

  test('friends to review are said on the button', async () => {
    useFriends.setState({ reviewDue: 2 } as never);
    await renderMe();
    expect(button('Edit profile, 2 to review in Friends')).toBeTruthy();
  });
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

test('Favourites offers your top rated (0.11.0)', async () => {
  await renderMe();
  expect(screen.getByText('Favourites')).toBeTruthy();
  expect(screen.getByText('Use my top rated')).toBeTruthy();
});

test('with no About, the line invites you to add one', async () => {
  useIdentity.setState({ about: '' });
  await renderMe();
  expect(screen.getByText('Add a line about you')).toBeTruthy();
});

test('the card shows my emoji', async () => {
  useIdentity.setState({ symbol: 'moon', colour: 'moss', picture: 'symbol' });
  await renderMe();
  expect(
    screen.getByTestId('avatar-symbol-moon', { includeHiddenElements: true }),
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
