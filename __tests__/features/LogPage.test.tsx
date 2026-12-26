// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert, AppState, Text } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LibraryBook } from '../../src/domain/library';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { LogPage, editionLine, paceLine } from '../../src/features/log/LogPage';
import { openLogFor } from '../../src/features/log/openLog';
import { useLibrary } from '../../src/stores/library';
import { useLog } from '../../src/stores/log';
import { useHowWasIt } from '../../src/stores/howWasIt';
import { useLogDraft } from '../../src/stores/logDraft';
import { useLogPage } from '../../src/stores/logPage';
import { useQuotes } from '../../src/stores/quotes';
import { useWords } from '../../src/stores/words';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import {
  DialPageGemsProvider,
  useCurrentPageGems,
} from '../../src/features/dialPageGems';
import { define, searchWeb } from '../../src/native/dictionary';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock('../../src/native/dictionary', () => ({
  canDefine: jest.fn(async () => true),
  define: jest.fn(async () => true),
  searchWeb: jest.fn(async () => {}),
}));

/** The dial's gems as plain buttons. */
function Gems() {
  const page = useCurrentPageGems();
  return (
    <>
      {page?.gems.map(gem => (
        <Text key={gem.key} accessibilityRole="button" onPress={gem.onPress}>
          {`gem ${gem.label}`}
        </Text>
      ))}
    </>
  );
}

/** The disc's page ring. */
const pageRing = () => screen.getByLabelText(/^Page you reached, \d+ of/);
const pageOnDisc = () => pageRing().props.accessibilityValue.now as number;

/** Turns the disc's page ring to `value`, a page at a time, as a screen reader does. */
async function turnTo(value: number) {
  while (pageOnDisc() !== value) {
    const actionName = pageOnDisc() < value ? 'increment' : 'decrement';
    await act(() =>
      fireEvent(pageRing(), 'accessibilityAction', {
        nativeEvent: { actionName },
      }),
    );
  }
}

const done = () => act(() => fireEvent.press(screen.getByLabelText('Done')));

const book: LibraryBook = {
  id: 'b1',
  isbn: '9780441013593',
  title: 'Dune',
  author: 'Frank Herbert',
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
};

const HOUR = 3_600_000;
const NOW = new Date('2026-11-27T20:00').getTime();
const session = (start: number, end: number, minutes: number, ago: number) => ({
  id: `s${start}`,
  startPage: start,
  endPage: end,
  minutes,
  endedAt: NOW - ago,
  source: 'manual' as const,
});

let log: jest.Mock;
let editBook: jest.Mock;
let saveDraft: jest.Mock;
let clearDraft: jest.Mock;

beforeEach(() => {
  log = jest.fn(async () => ({}));
  saveDraft = jest.fn();
  clearDraft = jest.fn(async () => {});
  useLogDraft.setState({ save: saveDraft, clear: clearDraft });
  useHowWasIt.setState({ request: null });
  editBook = jest.fn(async () => ({ ok: true }));
  useLogPage.setState({ open: null, minimized: false });
  useWords.setState({ words: [], loaded: true });
  useLog.setState({ timer: null, log });
  useLibrary.setState({
    books: [book],
    sessions: [{ ...session(0, 50, 60, HOUR), bookId: 'b1', notes: NO_NOTES }],
    covers: {},
    details: {
      b1: {
        publisher: 'Ace',
        published: '1965',
        subjects: [],
        description: null,
        fetchedAt: 1,
      },
    },
    select: (id: string) => useLibrary.setState({ selectedId: id }),
    editBook,
  } as any);
});

async function renderPage() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <LogPage />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
}

test('nothing shows until a screen opens it', async () => {
  await renderPage();
  expect(screen.queryByText('Log reading')).toBeNull();
});

test('opens for the book, from your page, with its edition, timer and words', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  expect(screen.getByText('Log reading')).toBeTruthy();
  expect(screen.getByLabelText('Dune, by Frank Herbert')).toBeTruthy();
  expect(screen.getByText(/From page 50/)).toBeTruthy();
  expect(screen.getByText('Ace · 1965 · ISBN 9780441013593')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Start reading' })).toBeTruthy();
  expect(screen.getByText('Words you look up are kept here.')).toBeTruthy();
});

test('Save logs the session and closes the page', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  await turnTo(80);
  await done();
  await waitFor(() =>
    expect(log).toHaveBeenCalledWith('b1', {
      startPage: 50,
      endPage: 80,
      minutes: 15,
      notes: NO_NOTES,
      source: 'manual',
    }),
  );
  await waitFor(() => expect(useLogPage.getState().open).toBeNull());
});

test('a new page count goes through the book edit, which keeps your pages', async () => {
  editBook.mockResolvedValueOnce({
    ok: false,
    errors: ['PAGES_BELOW_REACHED'],
  });
  await renderPage();
  await act(() => openLogFor('b1'));
  await turnTo(60);
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Total pages, 300' })),
  );
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('Total pages'), '40'),
  );
  await act(() => fireEvent.press(screen.getByText('Save')));
  await waitFor(() =>
    expect(editBook).toHaveBeenCalledWith('b1', {
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 40,
      binding: 'oxblood',
    }),
  );
  expect(
    screen.getByText(
      "The book can't be shorter than page 50, the furthest you've read.",
    ),
  ).toBeTruthy();
  expect(log).not.toHaveBeenCalled();
});

test('Discard with something typed asks before it discards', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  await turnTo(80);
  await act(() => fireEvent.press(screen.getByText('Discard')));
  expect(
    screen.getByText("What you typed and the time won't be saved."),
  ).toBeTruthy();
  expect(useLogPage.getState().open).not.toBeNull();
  // The sheet's Cancel: the log stays as it was.
  await act(() => fireEvent.press(screen.getByText('Cancel')));
  expect(screen.queryByText('Discard log')).toBeNull();
  expect(useLogPage.getState().open).not.toBeNull();
  expect(pageOnDisc()).toBe(80);
});

const pressBack = () =>
  act(() => fireEvent.press(screen.getByRole('button', { name: 'Back' })));

test('Back with nothing typed just closes', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  await pressBack();
  await waitFor(() => expect(useLogPage.getState().open).toBeNull());
});

test.each([
  ['Back', pressBack],
  ['a swipe in from the left edge', () => swipeBack('log-page')],
  [
    'escape',
    () =>
      act(() =>
        fireEvent(screen.getByTestId('log-page'), 'accessibilityEscape'),
      ),
  ],
])(
  '%s with something typed keeps the page waiting, unasked',
  async (_name, leave) => {
    await renderPage();
    await act(() => openLogFor('b1'));
    await turnTo(80);
    await leave();
    expect(screen.queryByText('Discard log')).toBeNull();
    expect(useLogPage.getState().minimized).toBe(true);
    await act(() => openLogFor('b1'));
    expect(pageOnDisc()).toBe(80);
  },
);

test('editing a session saves the edit, with no timer', async () => {
  const edit = jest.fn(async () => {});
  useLog.setState({ edit });
  const stored = { ...session(0, 50, 60, HOUR), bookId: 'b1', notes: NO_NOTES };
  await renderPage();
  await act(() => openLogFor('b1', { as: { mode: 'edit', session: stored } }));
  expect(screen.getByText('Edit session')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Start reading' })).toBeNull();
  await turnTo(55);
  await done();
  await waitFor(() =>
    expect(edit).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ id: 's0', startPage: 0, endPage: 55 }),
      NO_NOTES,
    ),
  );
});

/** What the dial does on the way to another tab. */
const goToTab = () => act(() => useLogPage.getState().leave?.(() => {}));

test('going to a tab keeps the page and what was typed, and it comes back as it was', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  await turnTo(80);
  await act(() => fireEvent.press(screen.getByRole('tab', { name: 'Notes' })));
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('A thought'), 'Slow middle'),
  );
  await goToTab();
  expect(useLogPage.getState().minimized).toBe(true);
  expect(useLogPage.getState().open).not.toBeNull();
  await act(() => openLogFor('b1'));
  expect(useLogPage.getState().minimized).toBe(false);
  expect(screen.getByLabelText('A thought').props.value).toBe('Slow middle');
  expect(pageOnDisc()).toBe(80);
});

test('going to a tab with nothing typed closes the page', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  await goToTab();
  await waitFor(() => expect(useLogPage.getState().open).toBeNull());
});

test('locked on the logging page for 40 minutes, the timer has counted them all', async () => {
  const start = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
  await renderPage();
  await act(() => openLogFor('b1'));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Start reading' })),
  );
  const started = useLog.getState().timer;
  // The phone locks: the app goes to the background and nothing ticks until it is back.
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.map(([, listener]) => listener);
  await act(() => listeners.forEach(tell => tell('background')));
  clock.mockReturnValue(start + 40 * 60_000);
  await act(() => listeners.forEach(tell => tell('active')));
  expect(useLog.getState().timer).toEqual(started);
  await waitFor(
    () =>
      expect(
        screen.getByLabelText(/^Minutes, /).props.accessibilityValue.now,
      ).toBe(40),
    { timeout: 3000 },
  );
  expect(useLog.getState().stopTimer()).toBe(40);
  clock.mockRestore();
});

test('the timer waits while you are on another screen, runs when you are back, and Discard ends it', async () => {
  await renderPage();
  await act(() => openLogFor('b1'));
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Start reading' })),
  );
  expect(useLog.getState().timer?.runningSince).not.toBeNull();
  await goToTab();
  expect(useLog.getState().timer?.runningSince).toBeNull();
  await act(() => openLogFor('b1'));
  expect(useLog.getState().timer?.runningSince).not.toBeNull();
  await act(() => fireEvent.press(screen.getByText('Discard')));
  await act(() => fireEvent.press(screen.getByText('Discard log')));
  expect(useLog.getState().timer).toBeNull();
});

test('each quote added is kept with the book, and leaves no draft to bring it back', async () => {
  const add = jest.fn(async () => null);
  useQuotes.setState({ quotes: [], loaded: true, add });
  await renderPage();
  await act(() => openLogFor('b1'));
  await act(() => fireEvent.press(screen.getByRole('tab', { name: 'Quotes' })));
  for (const text of ['Fear is the mind-killer.', 'The spice must flow.']) {
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('A quote'), text),
    );
    await act(() =>
      fireEvent(screen.getByLabelText('A quote'), 'submitEditing'),
    );
    expect(add).toHaveBeenLastCalledWith('b1', { text, page: null }, 300);
    expect(screen.getByLabelText('A quote').props.value).toBe('');
  }
  expect(add).toHaveBeenCalledTimes(2);
  expect(clearDraft).toHaveBeenCalled();
  expect(clearDraft.mock.invocationCallOrder.at(-1)!).toBeGreaterThan(
    saveDraft.mock.invocationCallOrder.at(-1)!,
  );
});

test('opening another book while a log waits asks first', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useLibrary.setState({
    books: [book, { ...book, id: 'b2', title: 'Emma' }],
  });
  await renderPage();
  await act(() => openLogFor('b1'));
  await turnTo(80);
  await goToTab();
  await act(() => openLogFor('b2'));
  expect(alert).toHaveBeenCalledWith(
    "You're already logging a book",
    "If you start this one, what you typed for Dune isn't saved and its timer stops.",
    expect.any(Array),
  );
  const buttons = alert.mock.calls[0]![2]!;
  await act(() => buttons.find(b => b.text === 'Go back to it')!.onPress!());
  expect(useLogPage.getState().open?.bookId).toBe('b1');
  expect(useLogPage.getState().minimized).toBe(false);
  await act(() => openLogFor('b2'));
  const again = alert.mock.calls[1]![2]!;
  await act(() =>
    again.find(b => b.text === 'Discard and start this')!.onPress!(),
  );
  expect(useLogPage.getState().open?.bookId).toBe('b2');
  alert.mockRestore();
});

describe('lines', () => {
  test('the edition joins what is known', () => {
    expect(editionLine('Ace', '1965', null)).toBe('Ace · 1965');
    expect(editionLine(null, undefined, '123')).toBe('ISBN 123');
    expect(editionLine(null, null, null)).toBeNull();
  });

  test('the pace says your speed and the time left', () => {
    expect(paceLine([session(0, 40, 60, HOUR)], 40, 280, NOW)).toBe(
      'About 40 pages an hour · about 6 h left',
    );
    expect(paceLine([session(0, 40, 60, HOUR)], 280, 280, NOW)).toBe(
      'About 40 pages an hour',
    );
    expect(paceLine([], 0, 280, NOW)).toBeNull();
  });
});

test('the disc carries Look up, Quote and Note, not the dial; a word looked up is kept on the disc page', async () => {
  const add = jest.fn(async () => null);
  useWords.setState({ words: [], loaded: true, add } as any);
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <DialPageGemsProvider>
          <LogPage />
          <Gems />
        </DialPageGemsProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  await act(() => openLogFor('b1'));
  expect(screen.queryByText(/^gem /)).toBeNull();
  await turnTo(72);
  await act(() => fireEvent.press(screen.getByLabelText('Add a note')));
  expect(screen.getByRole('tab', { name: 'Notes' })).toBeSelected();
  await act(() => fireEvent.press(screen.getByLabelText('Add a quote')));
  expect(screen.getByRole('tab', { name: 'Quotes' })).toBeSelected();
  await act(() => fireEvent.press(screen.getByLabelText('Look up a word')));
  await act(() =>
    fireEvent.changeText(screen.getByTestId('look-up-word'), ' sietch '),
  );
  await act(() =>
    fireEvent(screen.getByTestId('look-up-word'), 'submitEditing'),
  );
  await waitFor(() =>
    expect(add).toHaveBeenCalledWith(
      'b1',
      { word: 'sietch', meaning: null, page: 72 },
      300,
    ),
  );
  expect(define).toHaveBeenCalledWith('sietch');
  expect(screen.getByRole('tab', { name: 'Words' })).toBeSelected();
  expect(searchWeb).not.toHaveBeenCalled();
});

describe('the disc (1.0.0)', () => {
  test('an untouched page closes without asking, and the timer never started', async () => {
    await renderPage();
    await act(() => openLogFor('b1'));
    expect(useLog.getState().timer).toBeNull();
    expect(screen.queryByText('Discard log')).toBeNull();
    await pressBack();
    expect(screen.queryByText('Discard log')).toBeNull();
    await waitFor(() => expect(useLogPage.getState().open).toBeNull());
  });

  test('Start reading starts the timer, and the hub then pauses it', async () => {
    await renderPage();
    await act(() => openLogFor('b1'));
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Start reading' })),
    );
    expect(useLog.getState().timer?.bookId).toBe('b1');
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Pause timer' })),
    );
    expect(useLog.getState().timer?.runningSince).toBeNull();
  });

  test("Start reading asks before stopping another book's timer", async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useLibrary.setState({
      books: [book, { ...book, id: 'b2', title: 'Emma' }],
    });
    const emma = {
      bookId: 'b2',
      runningSince: null,
      accumulatedMs: 30 * 60_000,
    };
    useLog.setState({ timer: emma });
    await renderPage();
    await act(() => openLogFor('b1'));
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Start reading' })),
    );
    expect(useLog.getState().timer).toEqual(emma);
    expect(alert).toHaveBeenCalledWith(
      'Stop the timer for Emma?',
      "Its 30 minutes aren't saved yet. To keep them, tap Stop it and log that book.",
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0]![2]!;
    await act(() => buttons.find(b => b.text === 'Cancel')!.onPress?.());
    expect(useLog.getState().timer).toEqual(emma);
    await act(() =>
      buttons.find(b => b.text === 'Stop it and start this')!.onPress!(),
    );
    expect(useLog.getState().timer?.bookId).toBe('b1');
    alert.mockRestore();
  });

  test('turning the minutes with time on the timer asks first', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useLog.setState({
      timer: { bookId: 'b1', runningSince: null, accumulatedMs: 20 * 60_000 },
    });
    await renderPage();
    await act(() => openLogFor('b1'));
    await act(() =>
      fireEvent(screen.getByLabelText(/^Minutes, /), 'accessibilityAction', {
        nativeEvent: { actionName: 'increment' },
      }),
    );
    expect(alert).toHaveBeenCalledWith(
      'Stop the timer and set the minutes yourself?',
      undefined,
      expect.any(Array),
      expect.anything(),
    );
    const buttons = alert.mock.calls[0]![2]!;
    await act(() => buttons.find(b => b.text === 'Stop the timer')!.onPress!());
    expect(useLog.getState().timer).toBeNull();
    expect(
      screen.getByLabelText(/^Minutes, /).props.accessibilityValue.now,
    ).toBe(20);
    alert.mockRestore();
  });

  test('what it holds is kept as a draft, and Done saves and lets it go', async () => {
    await renderPage();
    await act(() => openLogFor('b1'));
    await turnTo(80);
    await waitFor(() =>
      expect(saveDraft).toHaveBeenLastCalledWith(
        expect.objectContaining({ v: 1, bookId: 'b1', endPage: 80 }),
      ),
    );
    await done();
    await waitFor(() => expect(useLogPage.getState().open).toBeNull());
    expect(clearDraft).toHaveBeenCalled();
    // How was it? follows, with the session and its notes as saved.
    expect(useHowWasIt.getState().request).toMatchObject({
      bookId: 'b1',
      notes: NO_NOTES,
    });
  });

  test('editing a session asks no How was it?', async () => {
    useLog.setState({ edit: jest.fn(async () => {}) });
    const stored = {
      ...session(0, 50, 60, HOUR),
      bookId: 'b1',
      notes: NO_NOTES,
    };
    await renderPage();
    await act(() =>
      openLogFor('b1', { as: { mode: 'edit', session: stored } }),
    );
    expect(screen.queryByRole('button', { name: 'Start reading' })).toBeNull();
    await turnTo(55);
    await done();
    await waitFor(() => expect(useLogPage.getState().open).toBeNull());
    expect(useHowWasIt.getState().request).toBeNull();
  });

  test('a failed save keeps the page and the draft', async () => {
    log.mockRejectedValueOnce(new Error('disk full'));
    await renderPage();
    await act(() => openLogFor('b1'));
    await turnTo(80);
    await done();
    await waitFor(() => expect(log).toHaveBeenCalled());
    expect(useLogPage.getState().open).not.toBeNull();
    expect(clearDraft).not.toHaveBeenCalled();
    expect(pageOnDisc()).toBe(80);
  });

  test('a session brought back after a restart opens with what it held', async () => {
    await renderPage();
    await act(() =>
      useLogPage.getState().show({
        bookId: 'b1',
        as: { mode: 'new' },
        from: null,
        draft: {
          v: 1,
          bookId: 'b1',
          startPage: 50,
          endPage: 64,
          minutes: 22,
          quote: 'Fear is the mind-killer.',
          quotePage: '',
          thought: '',
          tab: 'quotes',
        },
      }),
    );
    expect(pageOnDisc()).toBe(64);
    expect(screen.getByRole('tab', { name: 'Quotes' })).toBeSelected();
    expect(screen.getByLabelText('A quote').props.value).toBe(
      'Fear is the mind-killer.',
    );
    // It holds something, so leaving keeps it waiting.
    await goToTab();
    expect(useLogPage.getState().minimized).toBe(true);
  });
});

test('the session being edited is not among the earlier quotes', async () => {
  const noted = (id: string, quote: string) => ({
    ...session(Number(id), Number(id) + 10, 20, HOUR),
    bookId: 'b1',
    notes: { ...NO_NOTES, quote },
  });
  const editing = noted('60', 'This one');
  useLibrary.setState({
    sessions: [noted('10', 'Earlier one'), editing],
  } as any);
  await renderPage();
  await act(() => openLogFor('b1', { as: { mode: 'edit', session: editing } }));
  await act(() => fireEvent.press(screen.getByRole('tab', { name: 'Quotes' })));
  expect(screen.getByText('“Earlier one”')).toBeTruthy();
  expect(screen.queryByText('“This one”')).toBeNull();
  expect(screen.getByLabelText('A quote').props.value).toBe('This one');
});

test('a page restored minimized (a waiting draft, the demo) shows no walkthrough until it is brought up', async () => {
  // The demo froze the app: the tip started on the put-away page, off screen, holding every tap.
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ ...NEW_MEMORY, seen: ['basics'], loaded: true });
  await renderPage();
  await act(async () => {
    useLogPage
      .getState()
      .show({ bookId: 'b1', as: { mode: 'new' }, from: null });
    useLogPage.getState().minimize();
  });
  expect(useWalkthroughs.getState().active).toBeNull();
  expect(useWalkthroughs.getState().reached).toEqual([]);
  await act(async () => useLogPage.getState().restore());
  expect(useWalkthroughs.getState().active).toBe('firstSession');
  // Put away again under its tip: the tip goes, unseen.
  await act(async () => useLogPage.getState().minimize());
  expect(useWalkthroughs.getState().active).toBeNull();
  expect(useWalkthroughs.getState().seen).not.toContain('firstSession');
  await act(async () => {
    useWalkthroughs.getState().forget();
    useWalkthroughs.setState({ loaded: false });
  });
});

test('the first Log reading shows its walkthrough on that first open', async () => {
  useWalkthroughs.getState().forget();
  useWalkthroughs.setState({ ...NEW_MEMORY, seen: ['basics'], loaded: true });
  await renderPage();
  await act(() => openLogFor('b1'));
  expect(useWalkthroughs.getState().active).toBe('firstSession');
  await act(async () => {
    useWalkthroughs.getState().forget();
    useWalkthroughs.setState({ loaded: false });
  });
});

describe('logging from an earlier page (1.1)', () => {
  /** Starts at page 10 of a book you are on page 50 of, and reads to 15. */
  async function logEarlier() {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    alert.mockClear();
    await renderPage();
    await act(() => openLogFor('b1'));
    await act(() =>
      fireEvent.press(screen.getByLabelText('Started on page 50')),
    );
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('Started on page'), '10'),
    );
    await act(() => fireEvent.press(screen.getByText('Save')));
    // The disc you hadn't turned goes back with the start.
    expect(pageOnDisc()).toBe(10);
    await turnTo(15);
    await done();
    const [title, , buttons] = alert.mock.calls.at(-1)!;
    expect(title).toBe('Move your page back to 15?');
    expect(log).not.toHaveBeenCalled();
    return (text: string) =>
      act(async () => buttons!.find(b => b.text === text)!.onPress?.());
  }

  test('Move takes your page back with the session', async () => {
    const press = await logEarlier();
    await press('Move to 15');
    expect(log).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ startPage: 10, endPage: 15, movePage: true }),
    );
  });

  test('Stay saves the session and leaves your page', async () => {
    const press = await logEarlier();
    await press('Stay on 50');
    expect(log).toHaveBeenCalledWith(
      'b1',
      expect.not.objectContaining({ movePage: true }),
    );
  });
});

test('a page moved back is where Log reading starts (1.1)', async () => {
  useLibrary.setState({ books: [{ ...book, pageSet: 20, pageSetAt: NOW }] });
  await renderPage();
  await act(() => openLogFor('b1'));
  expect(pageOnDisc()).toBe(20);
});

describe('a book that is not on Reading now (1.1)', () => {
  const MOVES = 'Saving moves this book to Reading now.';
  let calls: string[];
  let move: jest.Mock;

  function shelve(over: Partial<LibraryBook>) {
    calls = [];
    move = jest.fn(async () => {
      calls.push('move');
      return { ok: true };
    });
    log.mockImplementation(async () => {
      calls.push('log');
      return {};
    });
    useLibrary.setState({ books: [{ ...book, ...over }], move } as any);
  }

  test.each(['next', 'want', 'dnf'] as const)(
    'on %s it says so, and saving moves it before logging',
    async status => {
      shelve({ status });
      await renderPage();
      await act(() => openLogFor('b1'));
      expect(screen.getByText(MOVES)).toBeTruthy();
      await turnTo(60);
      await done();
      await waitFor(() => expect(calls).toEqual(['move', 'log']));
      expect(move).toHaveBeenCalledWith('b1', 'reading');
    },
  );

  test('a book on Reading now says nothing and is not moved', async () => {
    shelve({});
    await renderPage();
    await act(() => openLogFor('b1'));
    expect(screen.queryByText(MOVES)).toBeNull();
    await turnTo(60);
    await done();
    await waitFor(() => expect(calls).toEqual(['log']));
  });

  test('reading a finished book again starts at page 0 and moves it', async () => {
    shelve({ status: 'finished', finishedAt: NOW });
    await renderPage();
    await act(() =>
      openLogFor('b1', { as: { mode: 'new', finished: 'reread' } }),
    );
    expect(screen.getByText(/From page 0/)).toBeTruthy();
    expect(screen.getByText(MOVES)).toBeTruthy();
    await turnTo(10);
    await done();
    await waitFor(() => expect(calls).toEqual(['move', 'log']));
  });

  test('a finished book kept on Finished is logged and stays there', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    alert.mockClear();
    shelve({ status: 'finished', finishedAt: NOW });
    await renderPage();
    await act(() =>
      openLogFor('b1', { as: { mode: 'new', finished: 'keep' } }),
    );
    expect(screen.queryByText(MOVES)).toBeNull();
    await turnTo(10);
    await done();
    await waitFor(() => expect(calls).toEqual(['log']));
    // It has no page to move back.
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  test('a session that breaks the rules moves nothing', async () => {
    shelve({ status: 'want' });
    await renderPage();
    await act(() => openLogFor('b1'));
    await done();
    expect(calls).toEqual([]);
  });

  test('a move that fails logs nothing', async () => {
    shelve({ status: 'want' });
    move.mockResolvedValueOnce({ ok: false, error: 'PAGES_NEEDED' });
    await renderPage();
    await act(() => openLogFor('b1'));
    await turnTo(60);
    await done();
    expect(calls).toEqual([]);
    expect(useLogPage.getState().open).not.toBeNull();
  });

  test('the draft of a re-read keeps the answer', async () => {
    shelve({ status: 'finished', finishedAt: NOW });
    await renderPage();
    await act(() =>
      openLogFor('b1', { as: { mode: 'new', finished: 'reread' } }),
    );
    await turnTo(3);
    expect(saveDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ bookId: 'b1', finished: 'reread' }),
    );
  });
});
