// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LibraryBook } from '../../src/domain/library';
import { pickKey } from '../../src/domain/picks';
import { QUOTED_PICKS } from '../../src/domain/quotedPicks';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { LogPage } from '../../src/features/log/LogPage';
import { LogScreen } from '../../src/features/log/LogScreen';
import { haptics } from '../../src/ui/haptics';
import { useLogPage } from '../../src/stores/logPage';
import { useLaunch } from '../../src/stores/launch';
import { useCircles } from '../../src/stores/circles';
import { NO_GOALS } from '../../src/domain/goals';
import { useGoalsPage } from '../../src/stores/goalsPage';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';
import { useLog } from '../../src/stores/log';
import { dialInset } from '../../src/ui/dialInset';
import { palettes, shelfBend, sizes, spacing, type } from '../../src/ui/theme';
import { StyleSheet } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';

const navigate = jest.fn();
const setParams = jest.fn();

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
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
  ...over,
});

const want = Array.from({ length: 12 }, (_, i) =>
  book(`w${i}`, { status: 'want', addedAt: 100 + i, totalPages: 0 }),
);

async function renderLog() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <LogScreen
          navigation={
            { navigate, setParams, addListener: () => () => {} } as any
          }
          route={{ params: undefined } as any}
        />
        {/* Log reading opens over the tabs, as MainTabs mounts it. */}
        <LogPage />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
}

let move: jest.Mock;
let setPages: jest.Mock;
let finish: jest.Mock;
let stop: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useLogPage.setState({ open: null });
  move = jest.fn(async () => ({ ok: true }));
  setPages = jest.fn(async () => {});
  stop = jest.fn(async () => {});
  // Finishing moves the book in the store, as the real one does.
  finish = jest.fn(async (id: string, answers) => {
    useLibrary.setState(state => ({
      books: state.books.map(b =>
        b.id === id
          ? { ...b, status: 'finished', finishedAt: Date.now(), ...answers }
          : b,
      ),
    }));
  });
  useLibrary.setState({
    books: [
      book('r1'),
      ...want,
      book('f1', { status: 'finished', finishedAt: 50, rating: 4.5 }),
    ],
    sessions: [],
    links: [],
    covers: {},
    selectedId: 'r1',
    loaded: true,
    move,
    select: (id: string) => useLibrary.setState({ selectedId: id }),
    setPages,
    finish,
    stop,
    reads: [],
    goals: NO_GOALS,
  });
});

/** Nothing on Reading now: the chosen book then shows alone, whatever shelf it is on. */
const nothingReading = () =>
  useLibrary.setState(state => ({
    books: state.books.filter(b => b.status !== 'reading'),
  }));

/** Holds the shown book's cover for its Edit menu. */
async function holdShown() {
  const shown = useLibrary.getState().selectedId;
  await act(() =>
    fireEvent(screen.getAllByLabelText(`Book ${shown}`)[0]!, 'longPress'),
  );
}

/** Opens the shown book's Edit menu and chooses one of its choices, which waits for the menu to go. */
async function choose(title: string) {
  await holdShown();
  await act(() => fireEvent.press(screen.getByRole('button', { name: title })));
  await act(() => new Promise<void>(done => setTimeout(done, 400)));
}

test('Log runs under the floating dial, and its last line scrolls clear of it', async () => {
  await renderLog();
  const scroll = screen.getByTestId('log-scroll');
  // No home indicator in this frame: the dial's space plus a gutter.
  expect(
    StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom,
  ).toBe(dialInset(0));
});

test('each pile is a shelf of ten books with See all at its end', async () => {
  await renderLog();
  expect(screen.getByText('Want to read · 12')).toBeTruthy();
  expect(screen.getByLabelText('Want to read')).toBeTruthy();
  expect(screen.getByLabelText('Book w11')).toBeTruthy();
  expect(screen.getByLabelText('Book w2')).toBeTruthy();
  expect(screen.queryByLabelText('Book w1')).toBeNull();
  // The shelf starts on its middle book and names it underneath.
  expect(screen.getByLabelText('Book w7').props.accessibilityState).toEqual({
    selected: true,
  });
  await act(() => fireEvent.press(screen.getByLabelText('See all 12')));
  expect(navigate).toHaveBeenCalledWith('Pile', { status: 'want' });

  expect(screen.getByText('Finished · 1')).toBeTruthy();
  // A pile of one sits alone in the middle, with only its title and author under it.
  expect(screen.getByText('Book f1')).toBeTruthy();
  expect(screen.queryByText(/4\.5 stars/)).toBeNull();
  expect(screen.getAllByText('Someone').length).toBeGreaterThan(0);
  expect(screen.queryByText(/^Someone ·/)).toBeNull();
  expect(screen.queryByText(/Didn't finish ·/)).toBeNull();
});

test('tapping a side book on a pile brings it to the middle; tapping the middle one opens it', async () => {
  await renderLog();
  await act(() => fireEvent.press(screen.getByLabelText('Book w9')));
  expect(useLibrary.getState().selectedId).toBe('r1');
  expect(navigate).not.toHaveBeenCalled();
  await act(() => fireEvent.press(screen.getByLabelText('Book w7')));
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith('Book', { id: 'w7', from: null }),
  );
  expect(useLibrary.getState().selectedId).toBe('r1');
});

test('Move to… offers the other piles, and a move that worked is felt', async () => {
  const moved = jest.spyOn(haptics, 'moved');
  await renderLog();
  await choose('Move to…');
  move.mockResolvedValueOnce({ ok: false } as never);
  await act(() => fireEvent.press(screen.getByText('Want to read')));
  expect(move).toHaveBeenCalledWith('r1', 'want');
  expect(moved).not.toHaveBeenCalled();
  await choose('Move to…');
  move.mockResolvedValueOnce({ ok: true } as never);
  await act(() => fireEvent.press(screen.getByText('Want to read')));
  expect(moved).toHaveBeenCalledTimes(1);
});

test('Didn’t finish asks why: a quick pick fills the reason, Skip keeps none', async () => {
  await renderLog();
  await choose('Move to…');
  await act(() => fireEvent.press(screen.getByText("Didn't finish")));
  expect(screen.getByText('What made you stop?')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Too slow')));
  expect(screen.getByLabelText('Reason').props.value).toBe('Too slow');
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Save' })),
  );
  expect(stop).toHaveBeenCalledWith('r1', 'Too slow');
  expect(move).not.toHaveBeenCalled();

  await choose('Move to…');
  await act(() => fireEvent.press(screen.getByText("Didn't finish")));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Skip' })),
  );
  expect(stop).toHaveBeenLastCalledWith('r1', null);
});

test('a stopped book shows why, and the reason can be changed', async () => {
  nothingReading();
  useLibrary.setState(state => ({
    books: [
      ...state.books,
      book('d1', {
        status: 'dnf',
        finishedAt: 60,
        stoppedPage: 80,
        dnfReason: 'Maybe later',
      }),
    ],
    selectedId: 'd1',
  }));
  await renderLog();
  expect(screen.getAllByText('Maybe later').length).toBeGreaterThan(0);
  await act(() => fireEvent.press(screen.getByText('Why you stopped')));
  expect(screen.getByLabelText('Reason').props.value).toBe('Maybe later');
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Reason'), 'Too long'),
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Save' })),
  );
  expect(stop).toHaveBeenCalledWith('d1', 'Too long');
});

test('a book with no page count asks for it before it goes to Reading', async () => {
  nothingReading();
  move.mockResolvedValueOnce({ ok: false, error: 'PAGES_NEEDED' });
  useLibrary.setState({ selectedId: 'w3' });
  await renderLog();
  expect(screen.getByText('No page count yet')).toBeTruthy();
  await choose('Start reading');
  expect(screen.getByText('How many pages?')).toBeTruthy();
  await act(() => fireEvent.changeText(screen.getByLabelText('Pages'), '320'));
  await act(() =>
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Start reading' }).at(-1)!,
    ),
  );
  expect(setPages).toHaveBeenCalledWith('w3', 320);
  expect(move).toHaveBeenLastCalledWith('w3', 'reading');
});

test('finishing asks for a rating and review, then shows the summary', async () => {
  await renderLog();
  await choose('Mark as finished');
  expect(screen.getByText('You finished it')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByTestId('star-4')));
  await act(() => fireEvent.press(screen.getByTestId('star-4')));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Review'), 'Good'),
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Save' })),
  );
  expect(finish).toHaveBeenCalledWith('r1', { rating: 3.5, review: 'Good' });
  expect(move).not.toHaveBeenCalled();
  expect(screen.getByText('Sessions')).toBeTruthy();
  expect(screen.getByLabelText('3.5 stars')).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Done' })),
  );
  expect(screen.queryByText('You finished it')).toBeNull();
});

test('Move to… Finished asks the same, and Skip keeps what the book had', async () => {
  useLibrary.setState(state => ({
    books: state.books.map(b =>
      b.id === 'r1' ? { ...b, rating: 2, review: 'Earlier' } : b,
    ),
  }));
  await renderLog();
  await choose('Move to…');
  await act(() => fireEvent.press(screen.getByText('Finished')));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Skip' })),
  );
  expect(finish).toHaveBeenCalledWith('r1', { rating: 2, review: 'Earlier' });
  expect(move).not.toHaveBeenCalled();
});

test('a finished book can be rated again, without the summary', async () => {
  nothingReading();
  useLibrary.setState({ selectedId: 'f1' });
  await renderLog();
  expect(screen.getAllByText('4.5 stars').length).toBeGreaterThan(0);
  await act(() => fireEvent.press(screen.getByText('Your rating')));
  await act(() => fireEvent.press(screen.getByTestId('star-5')));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Save' })),
  );
  expect(finish).toHaveBeenCalledWith('f1', { rating: 5, review: null });
  expect(screen.queryByText('Sessions')).toBeNull();

  await act(() => fireEvent.press(screen.getByText('Your rating')));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: /Clear/ })),
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Save' })),
  );
  expect(finish).toHaveBeenLastCalledWith('f1', { rating: null, review: null });
});

test('View more holds this book’s stats and your reading as two grids', async () => {
  await renderLog();
  expect(screen.queryByText('Speed')).toBeNull();
  expect(screen.queryByText('Streak')).toBeNull();
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  expect(screen.getByText('This book')).toBeTruthy();
  expect(screen.getByText('Speed')).toBeTruthy();
  expect(screen.getByText('Likely finish')).toBeTruthy();
  expect(screen.getByText('Your reading')).toBeTruthy();
  expect(screen.getByText('Streak')).toBeTruthy();
  expect(screen.getByText('Minutes per week, every book')).toBeTruthy();
});

test('the goal tile shows the goals that are set, and opens the questions', async () => {
  const year = new Date().getFullYear();
  useLibrary.setState(state => ({
    books: [
      ...state.books,
      book('f2', { status: 'finished', finishedAt: Date.now() }),
    ],
    reads: [
      {
        bookId: 'r1',
        startedAt: null,
        finishedAt: Date.now() - 1000,
        stoppedPage: null,
        rating: null,
        review: null,
        reason: null,
      },
    ],
  }));
  await renderLog();
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  expect(screen.getByText(`2 books finished in ${year}`)).toBeTruthy();
  await act(() => fireEvent.press(screen.getByText('Set a reading goal')));
  expect(useGoalsPage.getState().visible).toBe(true);
  useGoalsPage.getState().close();

  await act(() =>
    useLibrary.setState({ goals: { ...NO_GOALS, books: 24, days: 5 } }),
  );
  expect(screen.getByText(`Books in ${year}`)).toBeTruthy();
  expect(screen.getByText('2 of 24')).toBeTruthy();
  expect(screen.getByText('0 of 5')).toBeTruthy();
  expect(screen.queryByText('Minutes today')).toBeNull();
  expect(
    screen.getByLabelText(
      `Goals. Books in ${year}: 2 of 24. Days this week: 0 of 5. Change your goals`,
    ),
  ).toBeTruthy();
});

test('a book lists its earlier reads, newest first, with their rating and reason', async () => {
  nothingReading();
  const at = (iso: string) => new Date(iso).getTime();
  useLibrary.setState({
    selectedId: 'f1',
    reads: [
      {
        bookId: 'f1',
        startedAt: null,
        finishedAt: at('2025-02-02T12:00'),
        stoppedPage: 80,
        rating: null,
        review: null,
        reason: 'Lost interest',
      },
      {
        bookId: 'f1',
        startedAt: null,
        finishedAt: at('2025-03-03T12:00'),
        stoppedPage: null,
        rating: 4.5,
        review: 'Better the second time',
        reason: null,
      },
      {
        bookId: 'r1',
        startedAt: null,
        finishedAt: at('2025-04-04T12:00'),
        stoppedPage: null,
        rating: null,
        review: null,
        reason: null,
      },
    ],
  });
  await renderLog();
  expect(screen.queryByText(/^Finished .*2025$/)).toBeNull();
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  const finished = screen.getByText(/^Finished .*2025$/);
  const stopped = screen.getByText(/^Stopped on page 80, .*2025$/);
  expect(screen.getAllByText(/2025$/)).toEqual([finished, stopped]);
  expect(screen.getByText('Better the second time')).toBeTruthy();
  expect(screen.getByText('Lost interest')).toBeTruthy();
});

test('Edit book opens the book’s edit screen', async () => {
  await renderLog();
  await choose('Edit book');
  expect(navigate).toHaveBeenCalledWith('EditBook', { id: 'r1' });
});

test('a book you read with no page count asks for it before you log', async () => {
  useLibrary.setState(state => ({
    books: state.books.map(b => (b.id === 'r1' ? { ...b, totalPages: 0 } : b)),
  }));
  await renderLog();
  expect(screen.queryByText('Log reading')).toBeNull();
  await act(() => fireEvent.press(screen.getByLabelText('Show more')));
  await act(() => fireEvent.press(screen.getByText('Add the page count')));
  expect(navigate).toHaveBeenCalledWith('EditBook', {
    id: 'r1',
    focus: 'pages',
  });
});

test('holding a book on a shelf opens its Edit menu; no buttons float round it', async () => {
  await renderLog();
  await act(() => fireEvent(screen.getByLabelText('Book w9'), 'longPress'));
  expect(
    screen.queryByRole('button', { name: 'Put the book back' }),
  ).toBeNull();
  expect(screen.getByText('Book w9')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Start reading' })).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Edit book' })),
  );
  await act(() => new Promise<void>(done => setTimeout(done, 400)));
  expect(navigate).toHaveBeenCalledWith('EditBook', { id: 'w9' });
});

test('Log keeps the book’s choices in one Edit menu, not a list of rows', async () => {
  await renderLog();
  expect(screen.queryByText('Mark as finished')).toBeNull();
  expect(screen.queryByText('Remove from shelf')).toBeNull();
  await holdShown();
  for (const title of [
    'Log reading',
    'Mark as finished',
    'Edit book',
    'Move to…',
  ])
    expect(
      screen.getAllByRole('button', { name: title }).length,
    ).toBeGreaterThan(0);
  // The book it is about, and where it is now.
  expect(screen.getByTestId('menu-cover')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Move to…' }).props.accessibilityValue,
  ).toEqual({ text: 'Reading now' });
  // Its page, rating, lists and Remove are on Edit book (1.2).
  expect(screen.queryByText('Change page…')).toBeNull();
  expect(screen.queryByText('Remove from shelf')).toBeNull();
});

test('the painting of a circle the book is read in shows faintly behind Reading now (0.11.0)', async () => {
  useCircles.setState({
    circles: [
      {
        id: 'c1',
        name: 'Seaside',
        unread: 0,
        bookTitle: 'Book r1',
        binding: 'plum',
        books: [],
        background: 6,
      },
    ],
  } as never);
  useLibrary.setState({
    links: [{ bookId: 'r1', circleId: 'c1', circleBookId: 'main' }] as never,
  });
  await renderLog();
  expect(screen.getByTestId('reading-now-painting')).toBeTruthy();
});

test('View more leaves the painting as it was', async () => {
  useCircles.setState({
    circles: [
      {
        id: 'c1',
        name: 'Seaside',
        unread: 0,
        bookTitle: 'Book r1',
        binding: 'plum',
        books: [],
        background: 6,
      },
    ],
  } as never);
  useLibrary.setState({
    links: [{ bookId: 'r1', circleId: 'c1', circleBookId: 'main' }] as never,
  });
  await renderLog();
  const resize = (height: number) =>
    act(() =>
      fireEvent(screen.getByTestId('reading-now'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
      }),
    );
  const tall = () =>
    StyleSheet.flatten(screen.getByTestId('reading-now-painting').props.style)
      .height;

  await resize(400);
  const closed = 400 + spacing.sm;
  expect(tall()).toBe(closed);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Show more' })),
  );
  await resize(900);
  expect(tall()).toBe(closed);
  await act(() => fireEvent.press(screen.getByTestId('details-arrow')));
  await resize(420);
  expect(tall()).toBe(closed + 20);
});

test('a book in no circle with a painting has none behind it', async () => {
  useCircles.setState({ circles: [] } as never);
  await renderLog();
  expect(screen.queryByTestId('reading-now-painting')).toBeNull();
});

describe('the timer lives in Log reading', () => {
  afterEach(() => useLog.setState({ timer: null }));

  test('Log has no timer of its own; Log reading opens the page with Start reading', async () => {
    useLog.setState({ timer: null });
    await renderLog();
    expect(screen.queryByText('Start reading')).toBeNull();
    expect(screen.queryByLabelText(/^Timer/)).toBeNull();
    await act(() =>
      fireEvent(
        screen.getByRole('tab', { name: 'Book r1' }),
        'accessibilityAction',
        { nativeEvent: { actionName: 'log' } },
      ),
    );
    expect(
      await screen.findByRole('button', { name: 'Start reading' }),
    ).toBeTruthy();
  });

  test('a running timer has no pill on Log; Log reading shows it on the disc', async () => {
    useLog.setState({
      timer: {
        bookId: 'r1',
        runningSince: Date.now() - 25 * 60_000,
        accumulatedMs: 0,
      },
    });
    await renderLog();
    expect(screen.queryByLabelText(/Opens Log reading/)).toBeNull();
    await act(() =>
      fireEvent(
        screen.getByRole('tab', { name: 'Book r1' }),
        'accessibilityAction',
        { nativeEvent: { actionName: 'log' } },
      ),
    );
    expect(
      await screen.findByRole('button', { name: 'Pause timer' }),
    ).toBeTruthy();
    expect(screen.getByLabelText(/^Timer 25:0\d$/)).toBeTruthy();
  });
});

describe('Reading now (0.9.2)', () => {
  const at = new Date('2026-11-12T19:30').getTime();
  beforeEach(() => {
    useLibrary.setState({
      sessions: [
        {
          id: 's1',
          bookId: 'r1',
          startPage: 30,
          endPage: 58,
          minutes: 28,
          endedAt: at,
          source: 'manual',
          notes: NO_NOTES,
        } as any,
      ],
    });
  });

  /** The middle cover's own action, as a swipe or a screen reader runs it. */
  async function swipe(action: 'log' | 'more') {
    const cover = screen.getByRole('tab', { name: 'Book r1' });
    await act(() =>
      fireEvent(cover, 'accessibilityAction', {
        nativeEvent: { actionName: action },
      }),
    );
  }

  test('the history waits inside View more', async () => {
    await renderLog();
    expect(screen.queryByText('Pages 30–58')).toBeNull();
    await act(() => fireEvent.press(screen.getByLabelText('Show more')));
    expect(screen.getByText('Pages 30–58')).toBeTruthy();
  });

  test('swiping the middle cover up opens View more', async () => {
    await renderLog();
    await swipe('more');
    expect(screen.getByText('Pages 30–58')).toBeTruthy();
    expect(screen.getAllByLabelText('Show less')).toHaveLength(2);
  });

  test('swiping the middle cover down opens Log reading', async () => {
    await renderLog();
    await swipe('log');
    expect(await screen.findByText('Start reading')).toBeTruthy();
  });

  test('swiping down on a book with no page count opens Log reading asking for it', async () => {
    useLibrary.setState(state => ({
      books: state.books.map(b =>
        b.id === 'r1' ? { ...b, totalPages: 0 } : b,
      ),
    }));
    await renderLog();
    await swipe('log');
    expect(await screen.findByLabelText('Total pages')).toBeTruthy();
    expect(navigate).not.toHaveBeenCalledWith('EditBook', { id: 'r1' });
  });

  test('Log has no buttons of its own: swipe to log, hold the cover for Edit', async () => {
    await renderLog();
    expect(screen.queryByRole('button', { name: 'Log reading' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit Book r1' })).toBeNull();
  });

  test('Reading now ends in a gentle bend, with Want to read right under it', async () => {
    await renderLog();
    expect(
      screen.getByTestId('reading-now-bend', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  test('the bend casts a shadow without moving what is under it (1.2)', async () => {
    await renderLog();
    const hidden = { includeHiddenElements: true };
    const bend = screen.getByTestId('reading-now-bend', hidden);
    await act(() =>
      fireEvent(bend, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 28 } },
      }),
    );
    // Layers that all hang from the line, so none meets another edge to edge (seen as stripes).
    const layers = screen.getAllByTestId('bend-shadow', hidden);
    expect(layers.length).toBeGreaterThan(1);
    for (const l of layers)
      expect(l.props.d).toMatch(/^M0 1 Q 200 21 400 1 v /);
    // Together they come to the strength at the line.
    const clear = layers.reduce((c, l) => c * (1 - l.props.fillOpacity), 1);
    expect(1 - clear).toBeCloseTo(shelfBend.strength.light);
    // It takes 8 pt of the column, as the bare line did: 24 high, 8 in at the top and the foot.
    const style = StyleSheet.flatten(bend.props.style);
    expect(style.height + style.marginTop + style.marginBottom).toBe(8);
    expect(bend.props.pointerEvents).toBe('none');
  });

  test('Log shows one progress bar, the thin one under the title', async () => {
    await renderLog();
    expect(
      screen.queryByTestId('shelf-progress', { includeHiddenElements: true }),
    ).toBeNull();
    // The page line reads as one element, so its bar is found by its role prop.
    type Node = { props: Record<string, unknown>; children: unknown[] };
    const bars: Node[] = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object' || !('props' in node)) return;
      const host = node as Node;
      if (host.props.accessibilityRole === 'progressbar') bars.push(host);
      host.children.forEach(walk);
    };
    walk(screen.root);
    expect(bars).toHaveLength(1);
    const style = bars[0]?.props.style as StyleProp<ViewStyle>;
    expect(StyleSheet.flatten(style)).toMatchObject({
      height: sizes.thinBar,
    });
  });
});

test('Reading now has the main heading; the other shelves’ are smaller, their counts quieter', async () => {
  await renderLog();
  const look = (node: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(node.props.style as StyleProp<TextStyle>);
  expect(
    look(screen.getByRole('header', { name: 'Reading now' })),
  ).toMatchObject({ ...type.heading, color: palettes.light.ink });
  expect(
    screen.getByRole('header', { name: 'Want to read · 12' }),
  ).toBeTruthy();
  expect(
    look(screen.getByRole('header', { name: 'Want to read · 12' })),
  ).toMatchObject(type.headingSmall);
  expect(look(screen.getByText(' · 12'))).toMatchObject({
    color: palettes.light.faded,
  });
});

describe('the launch waits for Log’s first covers', () => {
  beforeEach(() => {
    useLaunch.setState({ coversReady: false });
  });

  test('Reading now tells the launch once its covers have drawn', async () => {
    await renderLog();
    expect(useLaunch.getState().coversReady).toBe(true);
  });

  test('a picture cover holds the launch until it loads', async () => {
    useLibrary.setState({ covers: { r1: 'data:image/png;base64,AA' } });
    await renderLog();
    expect(useLaunch.getState().coversReady).toBe(false);
    for (const image of screen.getAllByTestId('cover-image', {
      includeHiddenElements: true,
    }))
      await fireEvent(image, 'load');
    expect(useLaunch.getState().coversReady).toBe(true);
  });

  test('with nothing on Reading now there is nothing to wait for', async () => {
    useLibrary.setState({ books: want, selectedId: null });
    await renderLog();
    expect(useLaunch.getState().coversReady).toBe(true);
  });
});

const HIDDEN = { includeHiddenElements: true };
test('a book you own gives off its colour in Reading now, and nothing else does (1.2)', async () => {
  useLibrary.setState({
    books: [
      book('r1', { owned: true }),
      book('r2'),
      book('w1', { status: 'want', owned: true }),
    ],
  });
  await renderLog();
  expect(screen.getAllByTestId('cover-glow', HIDDEN)).toHaveLength(1);
  await act(async () => {
    useLibrary.setState({ selectedId: 'r2' });
  });
  await waitFor(() =>
    expect(screen.queryByTestId('cover-glow', HIDDEN)).toBeNull(),
  );
});

test('a borrowed book is on Reading now and on Borrowed, with whose it is', async () => {
  useLibrary.setState({ books: [book('r1', { borrowed: true })] });
  useLoans.setState({
    loans: [
      {
        id: 'L1',
        bookId: 'r1',
        role: 'borrower',
        state: 'active',
        peer: { address: 'off1jo', name: 'Jonah', emoji: '', colour: '' },
        edition: { title: 'Book r1', totalPages: 300 },
        returnBy: null,
        progress: null,
        createdAt: 1,
        closedAt: null,
      },
    ] as any,
  });
  await renderLog();
  expect(screen.getByText('Borrowed', { exact: false })).toBeTruthy();
  expect(screen.getByText('From Jonah')).toBeTruthy();
  expect(screen.getByLabelText("Jonah's copy")).toBeTruthy();
  await act(async () => useLoans.setState({ loans: [] }));
  expect(screen.queryByText('From Jonah')).toBeNull();
  expect(screen.queryByLabelText("Jonah's copy")).toBeNull();
});

describe('a copy lent out is on Lent alone (user, 2026-12-27)', () => {
  const lendOut = (bookId: string, state = 'active') =>
    useLoans.setState({
      loans: [
        {
          id: 'L1',
          bookId,
          role: 'lender',
          state,
          peer: { address: 'off1jo', name: 'Jonah', emoji: '', colour: '' },
          edition: { title: `Book ${bookId}`, totalPages: 300 },
          returnBy: null,
          progress: null,
          createdAt: 1,
          closedAt: null,
        },
      ] as any,
    });
  afterEach(() => useLoans.setState({ loans: [] }));

  test('it leaves Reading now when the friend accepts, and is back there when home', async () => {
    useLibrary.setState({
      books: [book('r1', { owned: true }), book('r2')],
    });
    lendOut('r1', 'offered');
    await renderLog();
    expect(screen.getByLabelText('Book r1')).toBeTruthy();
    await act(async () => lendOut('r1'));
    expect(screen.queryByLabelText('Book r1')).toBeNull();
    expect(screen.getByLabelText('Book r1, With Jonah')).toBeTruthy();
    expect(screen.getByLabelText('Book r2')).toBeTruthy();
    await act(async () => lendOut('r1', 'returned'));
    expect(screen.getByLabelText('Book r1')).toBeTruthy();
    expect(useLibrary.getState().books[0]).toEqual(book('r1', { owned: true }));
  });

  test('with every book lent, Shelf says so and still shows Lent', async () => {
    useLibrary.setState({ books: [book('r1', { owned: true })] });
    lendOut('r1');
    await renderLog();
    expect(screen.getByText('Your books are all with friends')).toBeTruthy();
    expect(screen.getByLabelText('Book r1, With Jonah')).toBeTruthy();
    expect(screen.queryByText('Or start with your own')).toBeNull();
  });
});

describe('Stoddle picks (1.2)', () => {
  const quoted = QUOTED_PICKS[0]!;
  const starter = (id: string, over: Partial<LibraryBook> = {}) =>
    book(id, {
      status: 'want',
      pick: true,
      stoddle: 'shelf',
      title: quoted.title,
      author: quoted.author,
      importKey: pickKey(quoted),
      ...over,
    });

  test('an empty Shelf offers them first, then your own books', async () => {
    useLibrary.setState({ books: [], selectedId: null });
    await renderLog();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Add Stoddle picks')).toBeGreaterThan(0);
    expect(tree.indexOf('Add Stoddle picks')).toBeLessThan(
      tree.indexOf('Scan your first book'),
    );
    await act(() => fireEvent.press(screen.getByText('Add Stoddle picks')));
    expect(
      screen.getByRole('radio', { name: 'On their own shelf' }),
    ).toBeChecked();
  });

  test('none shows before its cover is here', async () => {
    useLibrary.setState({ books: [starter('p1')], selectedId: null });
    await renderLog();
    expect(screen.queryByText(quoted.title)).toBeNull();
    expect(screen.getByText(/once their covers have arrived/)).toBeTruthy();
    expect(screen.queryByText('Add Stoddle picks')).toBeNull();
    await act(async () =>
      useLibrary.setState({ covers: { p1: 'data:image/jpeg;base64,/9j/P' } }),
    );
    expect(screen.getByText('Stoddle picks · 1')).toBeTruthy();
    expect(screen.queryByText(/once their covers have arrived/)).toBeNull();
  });

  test('their shelf sits below Reading next', async () => {
    useLibrary.setState(state => ({
      books: [
        ...state.books,
        book('n1', { status: 'next' }),
        book('p1', {
          status: 'want',
          pick: true,
          stoddle: 'shelf',
          title: quoted.title,
          importKey: pickKey(quoted),
        }),
      ],
      covers: { p1: 'data:image/jpeg;base64,/9j/PICK' },
    }));
    await renderLog();
    const shelves = screen
      .getAllByLabelText(
        /^(Reading now|Reading next|Stoddle picks|Want to read|Finished)$/,
      )
      .map(shelf => shelf.props.accessibilityLabel);
    expect(shelves).toEqual([
      'Reading now',
      'Reading next',
      'Stoddle picks',
      'Want to read',
      'Finished',
    ]);
  });

  test('they have a shelf of their own, off Want to read', async () => {
    useLibrary.setState(state => ({
      books: [...state.books, starter('p1')],
      covers: { p1: 'data:image/jpeg;base64,/9j/P' },
    }));
    await renderLog();
    expect(screen.getByText('Stoddle picks · 1')).toBeTruthy();
    expect(screen.getByText(`Want to read · ${want.length}`)).toBeTruthy();
  });
});

describe('the title under Reading now is always the middle cover’s (2026-12-26)', () => {
  const three = [
    book('r3', { addedAt: 30 }),
    book('r2', { addedAt: 20 }),
    book('r1', { addedAt: 10 }),
  ];

  /** The cover in Reading now's middle, and the book the lines under it are about. */
  function shown() {
    const shelf = within(screen.getByLabelText('Reading now'));
    return {
      cover: shelf.getByRole('tab', { selected: true }).props
        .accessibilityLabel,
      title: within(screen.getByTestId('reading-title')).getByRole('header')
        .props.children,
    };
  }

  test.each(['r1', 'r2', 'r3'])(
    '%s leaves Reading now while it is in the middle',
    async id => {
      useLibrary.setState({ books: three, selectedId: id });
      await renderLog();
      expect(shown()).toEqual({ cover: `Book ${id}`, title: `Book ${id}` });
      await act(() =>
        useLibrary.setState({
          books: three.map(b =>
            b.id === id ? { ...b, status: 'finished', finishedAt: 99 } : b,
          ),
        }),
      );
      const now = shown();
      expect(now.title).toBe(now.cover);
      expect(now.title).not.toBe(`Book ${id}`);
    },
  );

  test('the app opens again and the last book chosen is no longer being read', async () => {
    useLibrary.setState({ books: [...three, ...want], selectedId: 'w4' });
    await renderLog();
    const now = shown();
    expect(now.title).toBe(now.cover);
  });

  test('the books change order while the app is away', async () => {
    useLibrary.setState({ books: three, selectedId: 'r2' });
    await renderLog();
    await act(() =>
      useLibrary.setState({
        books: three.map(b => (b.id === 'r1' ? { ...b, addedAt: 40 } : b)),
      }),
    );
    expect(shown()).toEqual({ cover: 'Book r2', title: 'Book r2' });
  });
});

describe('the plus', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test.each([
    ['Type it in', 'Search'],
    ['Scan it', 'ScanBook'],
  ])('%s opens %s once the menu has gone', async (choice, screenName) => {
    await renderLog();
    await act(async () => {
      fireEvent.press(screen.getAllByLabelText('Add a book')[0]!);
    });
    expect(screen.getByText('Which way is easier?')).toBeTruthy();
    navigate.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: choice }));
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(navigate).toHaveBeenCalledWith(screenName);
  });
});
