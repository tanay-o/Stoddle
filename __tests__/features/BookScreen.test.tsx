// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { LibraryBook } from '../../src/domain/library';
import { pickKey } from '../../src/domain/picks';
import { QUOTED_PICKS } from '../../src/domain/quotedPicks';
import {
  BookScreen,
  resetBookViewLookups,
} from '../../src/features/log/BookScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';
import { useBloom } from '../../src/stores/bloom';
import { useBookCopies } from '../../src/stores/bookCopies';
import { useUnlocks } from '../../src/stores/unlocks';
import { useEditionCovers } from '../../src/stores/editionCovers';
import { useLists } from '../../src/stores/lists';
import { useLogPage } from '../../src/stores/logPage';
import { MEASURE_GIVE_UP_MS } from '../../src/ui/measure';
import {
  DialPageGemsProvider,
  useCurrentPageGems,
} from '../../src/features/dialPageGems';
import { Alert, Dimensions, Pressable, StyleSheet } from 'react-native';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { fitCover } from '../../src/domain/coverFlight';
import { coverSizes, spacing } from '../../src/ui/theme';
import { swipeBack } from '../../test-support/swipeBack';

/** Stands in for the dial: draws the gems the screen hands it, as buttons. */
function GemsProbe() {
  const page = useCurrentPageGems();
  return (
    <>
      {page?.gems.map(gem => (
        <Pressable
          key={gem.key}
          testID="page-gem"
          accessibilityRole="button"
          accessibilityLabel={gem.label}
          onPress={gem.onPress}
        />
      ))}
    </>
  );
}

const navigate = jest.fn();
const goBack = jest.fn();
const popTo = jest.fn();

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

async function renderBook(id: string, parent?: { navigate: jest.Mock }) {
  return renderBookWith(id, {}, parent);
}

async function renderBookWith(
  id: string,
  params: { unlock?: boolean },
  parent?: { navigate: jest.Mock },
) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <DialPageGemsProvider>
          <BookScreen
            navigation={
              {
                navigate,
                popTo,
                canGoBack: () => true,
                goBack,
                getParent: () => parent,
                addListener: () => () => {},
                dispatch: jest.fn(),
              } as any
            }
            route={{ params: { id, ...params } } as any}
          />
          <GemsProbe />
        </DialPageGemsProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  // The cover lands (here, without a flight: tests can't measure) before its circles take taps.
  await act(
    () =>
      new Promise<void>(done => setTimeout(done, 2 * MEASURE_GIVE_UP_MS + 50)),
  );
}

const openTab = async (name: string) =>
  await act(() => fireEvent.press(screen.getByRole('tab', { name })));

/** Opens the book's Edit menu and chooses one of its choices, which waits for the menu to go. */
async function choose(title: string, bookTitle = 'Book r1') {
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: `Edit ${bookTitle}` })),
  );
  // The menu's choice: the last match, since Log reading is a gem too.
  await act(() =>
    fireEvent.press(screen.getAllByRole('button', { name: title }).at(-1)!),
  );
  await act(() => new Promise<void>(done => setTimeout(done, 400)));
}

// The 3D copy's pictures are painted natively.
jest.mock('../../src/ui/bookSkin', () => {
  const image = { makeShaderOptions: () => ({}) };
  return {
    makeSkin: () => ({
      strip: image,
      inside: image,
      edges: image,
      page: image,
    }),
  };
});
// What is stuck on its pages is cut out natively too.
jest.mock('../../src/ui/bookMesh', () => ({
  ...jest.requireActual('../../src/ui/bookMesh'),
  tabMeshes: () => [],
}));
jest.mock('../../src/ui/pageTypefaces', () => ({
  loadPageTypefaces: async () => {},
}));
jest.mock('../../src/ui/bookPages', () => {
  const paper = () => ({ makeShaderOptions: () => null });
  return { paintPage: paper, paintBack: paper, pastOf: () => 0 };
});
jest.mock('../../src/features/scan/openBookPhoto', () => ({
  photographCover: jest.fn(async () => 'data:image/jpeg;base64,/9j/PHOTO'),
}));

let editBook: jest.Mock;
let fetchDetails: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  resetBookViewLookups();
  useUnlocks.getState().reset();
  // 20 Bloom: one cover to unlock.
  useBloom.setState({ balance: 20 });
  editBook = jest.fn(async () => ({ ok: true }));
  fetchDetails = jest.fn(async () => true);
  useAppearance.setState({ internet: 'always' });
  useLibrary.setState({
    books: [book('r1'), book('f1', { status: 'finished', rating: 4 })],
    sessions: [],
    links: [],
    covers: { r1: 'data:image/jpeg;base64,/9j/MINE' },
    details: {},
    selectedId: 'r1',
    loaded: true,
    editBook,
    fetchDetails,
    detailsFetching: {},
    detailsFailed: {},
    select: (id: string) => useLibrary.setState({ selectedId: id }),
  });
});

test('no buttons float round the cover: a book you are reading keeps its choices in Edit', async () => {
  await renderBook('r1');
  expect(screen.queryByRole('button', { name: 'Mark as finished' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Other covers' })).toBeNull();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Edit Book r1' })),
  );
  // Log reading is both a gem and a choice in the menu.
  expect(screen.getAllByRole('button', { name: 'Log reading' })).toHaveLength(
    2,
  );
  for (const title of [
    'Mark as finished',
    'Edit book',
    'Move to…',
    'Add to a list…',
    'Remove from shelf',
  ])
    expect(screen.getByRole('button', { name: title })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Get details' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Other covers' })).toBeNull();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Cancel' })),
  );

  await choose('Log reading');
  expect(useLibrary.getState().selectedId).toBe('r1');
  // Log reading opens in place over the book view, with no trip back to Log.
  expect(useLogPage.getState().open?.bookId).toBe('r1');
  expect(popTo).not.toHaveBeenCalled();
  useLogPage.setState({ open: null });
  await choose('Edit book');
  expect(navigate).toHaveBeenCalledWith('EditBook', { id: 'r1' });
});

test('Fetch Details Again sits in the Edit menu, as the Internet setting allows', async () => {
  setBookLookup({ online: async () => true } as unknown as BookLookup);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderBook('r1');
  await choose('Look up details again');
  expect(fetchDetails).toHaveBeenCalledWith('r1');
  expect(alert).toHaveBeenCalledWith('Details updated');
  alert.mockRestore();
});

test('with lookups off, the Edit menu has no Fetch Details Again', async () => {
  useAppearance.setState({ internet: 'never' });
  await renderBook('r1');
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Edit Book r1' })),
  );
  expect(
    screen.queryByRole('button', { name: 'Look up details again' }),
  ).toBeNull();
});

/** Taps the large cover; it opens once it has measured where it sits (here, never: it gives up). */
async function tapCover(cover: ReturnType<typeof screen.getByLabelText>) {
  await act(() => cover.props.onAccessibilityTap());
  await act(
    () => new Promise<void>(done => setTimeout(done, MEASURE_GIVE_UP_MS + 50)),
  );
}

test('tapping the cover shows it on its own, as large as fits, and opens no menu', async () => {
  await renderBook('r1');
  expect(screen.queryByTestId('cover-display')).toBeNull();
  const cover = screen.getByLabelText('Book r1, cover');
  expect(cover.props.accessibilityHint).toBe('Shows it full size');
  await tapCover(cover);
  expect(screen.getByTestId('cover-display')).toBeTruthy();
  // The whole window inside the safe area (none here): the dial and the gems step away.
  const window = Dimensions.get('window');
  const fit = fitCover(
    {
      width: window.width,
      height: window.height - spacing.md,
    },
    coverSizes.large.width / coverSizes.large.height,
    spacing.md,
  );
  const box = StyleSheet.flatten(
    screen.getByTestId('cover-display-box').props.style,
  );
  expect(box).toMatchObject({
    left: fit.x,
    top: fit.y,
    width: fit.width,
    height: fit.height,
  });
  expect(fit.width).toBeGreaterThan(coverSizes.large.width);
  expect(screen.queryByRole('button', { name: 'Edit book' })).toBeNull();
});

test('tapping the full-size cover again puts it back', async () => {
  await renderBook('r1');
  await tapCover(screen.getByLabelText('Book r1, cover'));
  expect(screen.getByTestId('cover-display')).toBeTruthy();
  await act(() =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Book r1, cover, full size' }),
    ),
  );
  await act(() => new Promise<void>(done => setTimeout(done, 600)));
  expect(screen.queryByTestId('cover-display')).toBeNull();
});

test('the menu of a finished book offers a re-read and its rating, not logging', async () => {
  await renderBook('f1');
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Edit Book f1' })),
  );
  expect(screen.getByRole('button', { name: 'Read it again' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Your rating' })).toBeTruthy();
  // Only the gem round the dial, which is there on every shelf (1.1): not in the menu.
  expect(screen.getAllByRole('button', { name: 'Log reading' })).toHaveLength(
    1,
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Cancel' })),
  );
  // The rating shows with the details.
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Book details' })),
  );
  expect(screen.getByText('4 stars')).toBeTruthy();
});

test('with lookups off in Settings, opening a book sends nothing', async () => {
  useAppearance.setState({ internet: 'never' });
  const online = jest.fn(async () => true);
  setBookLookup({ online } as unknown as BookLookup);
  await renderBook('r1');
  await act(() => new Promise<void>(done => setTimeout(done, 50)));
  expect(online).not.toHaveBeenCalled();
  expect(fetchDetails).not.toHaveBeenCalled();
});

test('a book without its details fetches them, and its editions, the first time it opens', async () => {
  setBookLookup({ online: async () => true } as unknown as BookLookup);
  await renderBook('r1');
  await act(() => new Promise<void>(done => setTimeout(done, 50)));
  expect(fetchDetails).toHaveBeenCalledWith('r1');
  await cleanup();
  await renderBook('r1');
  await act(() => new Promise<void>(done => setTimeout(done, 50)));
  expect(fetchDetails).toHaveBeenCalledTimes(1);
});

test('a book that already has its details and editions fetches nothing', async () => {
  const online = jest.fn(async () => true);
  setBookLookup({ online } as unknown as BookLookup);
  useLibrary.setState({
    details: {
      r1: {
        publisher: null,
        published: null,
        subjects: [],
        description: null,
        fetchedAt: 1,
      },
    },
  });
  useUnlocks.setState({
    editions: { r1: [{ editionKey: 'k', coverId: 1, year: null }] },
  });
  await renderBook('r1');
  await act(() => new Promise<void>(done => setTimeout(done, 50)));
  expect(fetchDetails).not.toHaveBeenCalled();
});

test('leaving waits for the cover to go back, then leaves', async () => {
  const listeners: Record<string, (event: any) => void> = {};
  const dispatch = jest.fn();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <GestureHandlerRootView>
        <BookScreen
          navigation={
            {
              navigate,
              popTo,
              canGoBack: () => true,
              goBack: jest.fn(),
              dispatch,
              addListener: (name: string, fn: (event: any) => void) => {
                listeners[name] = fn;
                return () => {};
              },
            } as any
          }
          route={{ params: { id: 'r1', from: null } } as any}
        />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  const preventDefault = jest.fn();
  const action = { type: 'GO_BACK' };
  await act(() => listeners.beforeRemove({ preventDefault, data: { action } }));
  expect(preventDefault).toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
  await waitFor(() => expect(dispatch).toHaveBeenCalledWith(action), {
    timeout: 2000,
  });
});

/** The box the flying cover lands in: the large cover's own place, not the padded row round it. */
const landingBox = () => {
  const place = screen.getByTestId('cover-place');
  const style = StyleSheet.flatten(place.props.style);
  return { width: style.width, height: style.height };
};

test('the cover flies into a box the size of the large cover, so it lands centred', async () => {
  await renderBook('r1');
  expect(landingBox()).toEqual({ width: 180, height: 264 });
});

describe('the editions carousel', () => {
  const editions = [
    { editionKey: 'e1', coverId: 11, year: 1965 },
    { editionKey: 'e2', coverId: 12, year: null },
  ];
  const DETAILS = {
    publisher: null,
    published: null,
    subjects: [],
    description: null,
    fetchedAt: 1,
  };
  const MINE = 'data:image/jpeg;base64,/9j/MINE';
  const turn = (by: 'increment' | 'decrement') =>
    act(() =>
      fireEvent(
        screen.getByLabelText('Editions of Book r1'),
        'accessibilityAction',
        {
          nativeEvent: { actionName: by },
        },
      ),
    );

  beforeEach(() => {
    useLibrary.setState({ details: { r1: DETAILS } });
    useUnlocks.setState({
      loaded: true,
      editions: { r1: editions },
      unlocks: [
        {
          bookId: 'r1',
          coverId: null,
          tier: null,
          readNumber: 1,
          unlockedAt: 0,
          image: MINE,
        },
        {
          bookId: 'r1',
          coverId: 12,
          tier: 'rare',
          readNumber: 1,
          unlockedAt: 5,
          image: 'data:image/jpeg;base64,/9j/C12',
        },
      ],
    });
  });

  test('it opens on the cover the book wears, in the middle, says which edition, and what an unlock costs', async () => {
    await renderBook('r1');
    expect(screen.getByText('Edition 2 of 3')).toBeTruthy();
    expect(screen.getByText('Open for 20 Bloom')).toBeTruthy();
    expect(screen.queryByText('or 40 for better odds')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  });

  test('it still opens on the worn cover when the unlocks load after it opens', async () => {
    const all = useUnlocks.getState().unlocks;
    useUnlocks.setState({ loaded: false, unlocks: [] });
    await renderBook('r1');
    expect(screen.queryByLabelText('Editions of Book r1')).toBeNull();
    await act(() => useUnlocks.setState({ loaded: true, unlocks: all }));
    expect(screen.getByText('Edition 2 of 3')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  });

  test('scrolling down tells about the book, then the cover in the middle', async () => {
    useUnlocks.setState({
      editions: {
        r1: [
          {
            editionKey: 'e1',
            coverId: 11,
            year: 1965,
            publisher: 'Chilton',
            language: 'eng',
            pages: 412,
            isbn: '9780801950773',
          },
          { editionKey: 'e2', coverId: 12, year: null },
        ],
      },
    });
    await renderBook('r1');
    await openTab('Cover');
    expect(screen.getByText('Your cover')).toBeTruthy();
    expect(screen.getByText('Came with the book')).toBeTruthy();
    await turn('decrement');
    expect(screen.getByText('Another edition')).toBeTruthy();
    expect(screen.queryByText('Rare')).toBeNull();
    expect(screen.getByText('Opened, not in use')).toBeTruthy();
  });

  test('an unlocked cover sits on the left and can go on, keeping the old one', async () => {
    await renderBook('r1');
    await turn('decrement');
    expect(screen.getByText('Edition 1 of 3')).toBeTruthy();
    const keepWorn = jest.fn(async () => {});
    useUnlocks.setState({ keepWorn });
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Use this cover' })),
    );
    expect(keepWorn).toHaveBeenCalledWith('r1', MINE);
    expect(editBook).toHaveBeenCalledWith(
      'r1',
      {
        title: 'Book r1',
        author: 'Someone',
        totalPages: 300,
        binding: 'oxblood',
      },
      'data:image/jpeg;base64,/9j/C12',
    );
  });

  test('with a carousel the cover lands in the same box, where its middle card sits', async () => {
    await renderBook('r1');
    expect(screen.getByLabelText('Editions of Book r1')).toBeTruthy();
    expect(landingBox()).toEqual({ width: 180, height: 264 });
  });

  test('a book with no editions keeps its single cover, with no carousel', async () => {
    useUnlocks.setState({ editions: { r1: [] } });
    await renderBook('r1');
    expect(screen.queryByLabelText('Editions of Book r1')).toBeNull();
    expect(screen.getByLabelText('Book r1, cover')).toBeTruthy();
  });
});

describe("the book's gems", () => {
  const DETAILS = {
    publisher: null,
    published: null,
    subjects: [],
    description: null,
    fetchedAt: 1,
  };
  // With its details and editions on the phone, a book needs no details gem.
  beforeEach(() => {
    useLibrary.setState({ details: { r1: DETAILS, f1: DETAILS } });
    useUnlocks.setState({
      loaded: true,
      editions: { r1: [], f1: [] },
    });
  });

  test('+ (Log reading), Edit, Move and Lend rest round the dial, and the title has no Edit button', async () => {
    await renderBook('r1');
    const gems = screen
      .getAllByTestId('page-gem')
      .map(g => g.props.accessibilityLabel);
    expect(gems).toEqual([
      'Log reading',
      'Edit Book r1',
      'Move Book r1 to…',
      'Lend Book r1',
    ]);
    expect(screen.queryByText('Edit')).toBeNull();
  });

  test.each(['reading', 'next', 'want', 'finished', 'dnf'] as const)(
    'Log reading rests round the dial for a book on %s (1.1)',
    async status => {
      useLibrary.setState({ books: [book('r1', { status })] });
      await renderBook('r1');
      expect(
        screen
          .getAllByTestId('page-gem')
          .map(g => g.props.accessibilityLabel)[0],
      ).toBe('Log reading');
    },
  );

  test.each([
    ['Read it again', 'reread'],
    ['Leave it on Finished', 'keep'],
  ])('a finished book asks first: %s (1.1)', async (choice, finished) => {
    useLogPage.setState({ open: null });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderBook('f1');
    await act(() => fireEvent.press(screen.getByLabelText('Log reading')));
    expect(alert.mock.calls[0][0]).toBe('Reading it again?');
    expect(useLogPage.getState().open).toBeNull();
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map(b => b.text).sort()).toEqual([
      'Cancel',
      'Leave it on Finished',
      'Read it again',
    ]);
    await act(() => buttons.find(b => b.text === choice)!.onPress!());
    await waitFor(() =>
      expect(useLogPage.getState().open).toMatchObject({
        bookId: 'f1',
        as: { mode: 'new', finished },
      }),
    );
    useLogPage.setState({ open: null });
    alert.mockRestore();
  });

  test('a finished book with a log waiting goes back to it, without asking again (1.1)', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    alert.mockClear();
    const waiting = {
      bookId: 'f1',
      as: { mode: 'new' as const, finished: 'keep' as const },
      from: null,
      at: 1,
    };
    useLogPage.setState({ open: waiting, minimized: true, holds: () => true });
    await renderBook('f1');
    await act(() => fireEvent.press(screen.getByLabelText('Log reading')));
    await waitFor(() => expect(useLogPage.getState().minimized).toBe(false));
    expect(useLogPage.getState().open).toBe(waiting);
    expect(alert).not.toHaveBeenCalled();
    useLogPage.setState({ open: null, minimized: false, holds: null });
    alert.mockRestore();
  });

  test('the details wait under their arrow, with no Details gem', async () => {
    await renderBook('r1');
    expect(screen.queryByLabelText('Details')).toBeNull();
    expect(screen.queryByText('Counts in')).toBeNull();
    // The book's stats show without opening them.
    expect(screen.getByText('Words per minute')).toBeTruthy();
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Book details' })),
    );
    expect(screen.getByText('Counts in')).toBeTruthy();
  });

  test('Log reading opens in place, from the large cover', async () => {
    useLogPage.setState({ open: null });
    await renderBook('r1');
    await act(() => fireEvent.press(screen.getByLabelText('Log reading')));
    await waitFor(() =>
      expect(useLogPage.getState().open).toMatchObject({
        bookId: 'r1',
        as: { mode: 'new' },
      }),
    );
    expect(popTo).not.toHaveBeenCalled();
    useLogPage.setState({ open: null });
  });
});

describe('the pull card', () => {
  const editions = [{ editionKey: 'e1', coverId: 11, year: 1965 }];
  beforeEach(() => {
    useLibrary.setState({
      details: {
        r1: {
          publisher: null,
          published: null,
          subjects: [],
          description: null,
          fetchedAt: 1,
        },
      },
    });
    useUnlocks.setState({
      loaded: true,
      editions: { r1: editions },
      ahead: { downloaded: [11], missing: [], ready: { r1: [11] } },
      unlocks: [],
    });
  });

  const toRight = () =>
    act(() =>
      fireEvent(
        screen.getByLabelText('Editions of Book r1'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'increment' } },
      ),
    );

  test('none on the phone: the dotted Find more covers box, and a tap downloads them (2026-12-16)', async () => {
    useUnlocks.setState({ ahead: { downloaded: [], missing: [], ready: {} } });
    const findMore = jest.fn(async () => 'done' as const);
    useEditionCovers.setState({ finding: {}, findMore });
    await renderBook('r1');
    await toRight();
    expect(screen.queryByTestId('pull-card')).toBeNull();
    expect(screen.getByText('Find more covers')).toBeTruthy();
    expect(screen.getByText('1 edition')).toBeTruthy();
    await act(() =>
      fireEvent.press(screen.getByLabelText(/^Find more covers/)),
    );
    expect(findMore).toHaveBeenCalledWith('r1');
  });

  test('while they download the box fills a bar, and the details gem downloads too', async () => {
    useUnlocks.setState({ ahead: { downloaded: [], missing: [], ready: {} } });
    useEditionCovers.setState({ finding: { r1: { done: 1, total: 3 } } });
    await renderBook('r1');
    await toRight();
    expect(screen.getByText('2 of 3')).toBeTruthy();
    expect(screen.getByTestId('find-more-bar')).toBeTruthy();
    expect(
      screen.getAllByTestId('page-gem').map(g => g.props.accessibilityLabel),
    ).toContain('Getting details and covers');
    useEditionCovers.setState({ finding: {} });
  });

  test('a tap that finds none says why under the carousel', async () => {
    useUnlocks.setState({ ahead: { downloaded: [], missing: [], ready: {} } });
    useEditionCovers.setState({
      finding: {},
      findMore: jest.fn(async () => 'offline' as const),
    });
    await renderBook('r1');
    await toRight();
    await act(() =>
      fireEvent.press(screen.getByLabelText(/^Find more covers/)),
    );
    expect(
      screen.getByText(
        "You're offline. You can look for more covers when you're back online.",
      ),
    ).toBeTruthy();
  });

  test('one sealed card stands for every locked edition, and a tap opens the cover pull', async () => {
    await renderBook('r1');
    expect(screen.queryByLabelText('Locked cover, 1965')).toBeNull();
    await act(() =>
      fireEvent(
        screen.getByLabelText('Editions of Book r1'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'increment' } },
      ),
    );
    expect(screen.getByText('1 cover to find')).toBeTruthy();
    // The sealed card tells nothing about itself.
    await openTab('Cover');
    expect(
      screen.getByText('Open this cover to see its details.'),
    ).toBeTruthy();
    await act(() => fireEvent.press(screen.getByLabelText(/Open a cover/)));
    await act(
      () =>
        new Promise<void>(done => setTimeout(done, MEASURE_GIVE_UP_MS + 50)),
    );
    expect(navigate).toHaveBeenCalledWith('CoverPull', {
      id: 'r1',
      from: null,
    });
  });

  test('sent here to unlock with Bloom enough, it opens on the pull card', async () => {
    useBloom.setState({ balance: 20 });
    await renderBookWith('r1', { unlock: true });
    expect(screen.getByText('1 cover to find')).toBeTruthy();
    expect(screen.getByText('Edition 2 of 2')).toBeTruthy();
  });
});

describe('lists', () => {
  test('Add to list… puts the book on a new list, named in a prompt', async () => {
    const create = jest.fn(async () => 'l1');
    const add = jest.fn(async () => {});
    useLists.setState({ lists: [], members: {}, create, add });
    await renderBook('r1');
    await choose('Add to a list…');
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'New list…' })),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 400)));
    await act(() =>
      fireEvent.changeText(screen.getByLabelText('Name'), '  Summer  '),
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Add' })),
    );
    expect(create).toHaveBeenCalledWith('Summer');
    expect(add).toHaveBeenCalledWith('l1', 'r1');
  });

  test('a list the book is on shows a tick, and choosing it takes the book off', async () => {
    const drop = jest.fn(async () => {});
    useLists.setState({
      lists: [{ id: 'l1', name: 'Summer', createdAt: 1, position: 0 }],
      members: { l1: ['r1'] },
      drop,
    });
    await renderBook('r1');
    await choose('Add to a list…');
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: 'Summer', selected: true }),
      ),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 400)));
    expect(drop).toHaveBeenCalledWith('l1', 'r1');
  });

  test('an empty name is refused with a reason', async () => {
    const create = jest.fn(async () => 'l1');
    useLists.setState({ lists: [], members: {}, create });
    await renderBook('r1');
    await choose('Add to a list…');
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'New list…' })),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 400)));
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Add' })),
    );
    expect(create).not.toHaveBeenCalled();
    expect(
      screen.getByText('Give the list a name, up to 40 characters.'),
    ).toBeTruthy();
  });
});

describe('share with circle (0.11.0)', () => {
  test('a quote from a session goes to a circle the book is read in', async () => {
    const circleStore = require('../../src/stores/circle');
    const share = jest
      .spyOn(circleStore, 'shareWithCircle')
      .mockImplementation(async () => {});
    const { useCircles } = require('../../src/stores/circles');
    useCircles.setState({
      circles: [
        {
          id: 'c1',
          name: 'Sunday Readers',
          unread: 0,
          bookTitle: null,
          binding: 'plum',
          books: [],
          background: null,
        },
      ],
    });
    useLibrary.setState({
      links: [{ bookId: 'r1', circleId: 'c1', circleBookId: 'main' }],
      sessions: [
        {
          id: 's1',
          bookId: 'r1',
          startPage: 0,
          endPage: 10,
          minutes: 20,
          endedAt: 1,
          source: 'manual',
          notes: {
            chapter: null,
            feeling: null,
            note: null,
            quote: 'Fear is the mind-killer.',
            quotePage: 8,
          },
        },
      ],
    } as never);
    await renderBook('r1');
    await choose('Share with a circle…');
    await act(() =>
      fireEvent.press(
        screen.getByRole('checkbox', {
          name: '“Fear is the mind-killer.”, p. 8',
        }),
      ),
    );
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: 'Share with Sunday Readers' }),
      ),
    );
    expect(share).toHaveBeenCalledWith('c1', [
      {
        key: 'quote.s1',
        item: expect.objectContaining({
          book: 'main',
          kind: 'quote',
          text: 'Fear is the mind-killer.',
          page: 8,
        }),
      },
    ]);
    share.mockRestore();
  });
});

describe('owned (0.11.0)', () => {
  test('a book you own says so, and the Edit menu turns it off', async () => {
    const setOwned = jest.fn(async () => {});
    useLibrary.setState(state => ({
      books: state.books.map(b => (b.id === 'r1' ? { ...b, owned: true } : b)),
      setOwned,
    }));
    await renderBook('r1');
    expect(screen.getByLabelText('Owned')).toBeTruthy();
    await choose("I don't own it");
    expect(setOwned).toHaveBeenCalledWith('r1', false);
  });
});

describe('the details gem', () => {
  const gemLabels = () =>
    screen.getAllByTestId('page-gem').map(g => g.props.accessibilityLabel);

  test('offline, a book without details shows that they will download', async () => {
    setBookLookup({ online: async () => false } as unknown as BookLookup);
    await renderBook('r1');
    expect(gemLabels()).toContain('Details are on their way. Get them now');
    expect(fetchDetails).not.toHaveBeenCalled();
  });

  test('while the lookup runs it shows downloading, then a tick, then goes', async () => {
    setBookLookup({ online: async () => true } as unknown as BookLookup);
    useLibrary.setState({ detailsFetching: { r1: true } });
    await renderBook('r1');
    expect(gemLabels()).toContain('Getting details and covers');
    await act(() =>
      useLibrary.setState({
        detailsFetching: { r1: false },
        details: {
          r1: {
            publisher: null,
            published: null,
            subjects: [],
            description: null,
            fetchedAt: 1,
          },
        },
      }),
    );
    await act(() =>
      useUnlocks.setState({ loaded: true, editions: { r1: [] } }),
    );
    expect(gemLabels()).not.toContain('Getting details and covers');
  });

  test('a failed lookup says so, and a tap tries again', async () => {
    setBookLookup({ online: async () => true } as unknown as BookLookup);
    useLibrary.setState({ detailsFailed: { r1: true }, detailsFetching: {} });
    await renderBook('r1');
    fetchDetails.mockClear();
    await act(() =>
      fireEvent.press(
        screen.getByLabelText("The details didn't come through. Try again"),
      ),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 0)));
    expect(fetchDetails).toHaveBeenCalledWith('r1');
  });

  test('looked up but with no cover anywhere, it says so and offers a photo of the cover', async () => {
    setBookLookup({ online: async () => true } as unknown as BookLookup);
    useLibrary.setState({
      covers: {},
      details: {
        r1: {
          publisher: null,
          published: null,
          subjects: [],
          description: null,
          fetchedAt: 1,
        },
      },
    });
    useUnlocks.setState({ loaded: true, editions: { r1: [] } });
    await renderBook('r1');
    await act(() =>
      fireEvent.press(
        screen.getByLabelText('No cover found for this book. Add one'),
      ),
    );
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Take a photo' })),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 0)));
    const {
      photographCover,
    } = require('../../src/features/scan/openBookPhoto');
    expect(photographCover).toHaveBeenCalledWith('camera', expect.any(Number));
    expect(editBook).toHaveBeenCalledWith(
      'r1',
      expect.anything(),
      'data:image/jpeg;base64,/9j/PHOTO',
    );
  });

  test('with lookups off it says so, instead of a download that never comes', async () => {
    useAppearance.setState({ internet: 'never' });
    await renderBook('r1');
    expect(gemLabels()).toContain(
      'Internet lookups are off, so details and covers stay as they are',
    );
  });

  test('with lookups off, the gem explains and offers Settings or a photo', async () => {
    useAppearance.setState({ internet: 'never' });
    const alert = jest
      .spyOn(require('react-native').Alert, 'alert')
      .mockImplementation(() => {});
    await renderBook('r1');
    await act(() =>
      fireEvent.press(
        screen.getByLabelText(
          'Internet lookups are off, so details and covers stay as they are',
        ),
      ),
    );
    expect(alert.mock.calls[0]![0]).toBe('Internet lookups are off');
    expect(
      (alert.mock.calls[0]![2] as { text: string }[]).map(b => b.text),
    ).toEqual(['Settings', 'Take a photo', 'Cancel']);
  });

  test('with Ask each time, a tap asks first', async () => {
    setBookLookup({ online: async () => true } as unknown as BookLookup);
    useAppearance.setState({ internet: 'ask' });
    const alert = jest
      .spyOn(require('react-native').Alert, 'alert')
      .mockImplementation(() => {});
    await renderBook('r1');
    await act(() =>
      fireEvent.press(
        screen.getByLabelText('Details are on their way. Get them now'),
      ),
    );
    await act(() => new Promise<void>(done => setTimeout(done, 0)));
    expect(alert).toHaveBeenCalled();
  });
});

test('the way back floats over a page that fills the screen', async () => {
  useLibrary.setState({ books: [book('r1')] } as never);
  await renderBook('r1');
  const bar = screen.getByTestId('book-back-bar');
  expect(StyleSheet.flatten(bar.props.style)).toMatchObject({
    position: 'absolute',
    top: 0,
  });
  expect(bar.props.pointerEvents).toBe('box-none');
  const tree = JSON.stringify(screen.toJSON());
  // Drawn after the page, so it sits over it.
  expect(tree.indexOf('book-page')).toBeLessThan(tree.indexOf('book-back-bar'));
  // The same arrow as every other page's, with no word beside it.
  goBack.mockClear();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Back' })),
  );
  expect(goBack).toHaveBeenCalledTimes(1);
  expect(within(bar).queryByText('Shelf')).toBeNull();
});

test("a screen reader's escape goes back, and from the full-size cover only puts it back", async () => {
  await renderBook('r1');
  goBack.mockClear();
  await act(() =>
    fireEvent(screen.getByTestId('book-view'), 'accessibilityEscape'),
  );
  expect(goBack).toHaveBeenCalledTimes(1);
  await tapCover(screen.getByLabelText('Book r1, cover'));
  await act(() =>
    fireEvent(screen.getByTestId('cover-display'), 'accessibilityEscape'),
  );
  await act(() => new Promise<void>(done => setTimeout(done, 600)));
  expect(screen.queryByTestId('cover-display')).toBeNull();
  expect(goBack).toHaveBeenCalledTimes(1);
});

test('tabs under the stats: words first, then saved quotes and notes that open their session', async () => {
  useLogPage.setState({ open: null });
  const saved = {
    id: 's1',
    bookId: 'r1',
    startPage: 0,
    endPage: 10,
    minutes: 20,
    endedAt: 1,
    source: 'manual' as const,
    notes: {
      chapter: null,
      feeling: null,
      note: 'Slow middle',
      quote: 'Fear is the mind-killer.',
      quotePage: 8,
    },
  };
  useLibrary.setState({ sessions: [saved] });
  await renderBook('r1');
  expect(screen.getByRole('tab', { name: 'Words' })).toBeSelected();
  expect(screen.getByText('Add a word')).toBeTruthy();
  await openTab('Notes');
  expect(screen.getByText('Slow middle')).toBeTruthy();
  await openTab('Quotes');
  await act(() =>
    // The tab's own line comes first; History, under it, names the quote too.
    fireEvent.press(screen.getAllByText('“Fear is the mind-killer.”')[0]!),
  );
  expect(useLogPage.getState().open).toMatchObject({
    bookId: 'r1',
    as: { mode: 'edit', session: { id: 's1' } },
  });
  useLogPage.setState({ open: null });
});

test('with nothing saved, each tab says so', async () => {
  useUnlocks.setState({ loaded: true, editions: { r1: [] } });
  await renderBook('r1');
  await openTab('Quotes');
  expect(
    screen.getByText('Quotes you keep from this book show here.'),
  ).toBeTruthy();
  await openTab('Notes');
  expect(
    screen.getByText('Notes you make as you read show here.'),
  ).toBeTruthy();
  await openTab('Cover');
  expect(screen.getByText('No cover details for this book yet.')).toBeTruthy();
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

describe('the book walkthrough', () => {
  const keyboard = (isVisible: boolean) =>
    jest
      .mocked(useKeyboardState)
      .mockImplementation(((select: (s: unknown) => unknown) =>
        select({ isVisible })) as never);

  afterEach(() => keyboard(false));

  test('opening a book after basics starts it', async () => {
    walkthroughsReady();
    await renderBook('r1');
    expect(useWalkthroughs.getState().active).toBe('book');
  });

  test('a book page opened with the keyboard up waits', async () => {
    walkthroughsReady();
    keyboard(true);
    await renderBook('r1');
    expect(useWalkthroughs.getState().active).toBeNull();
  });
});

test('a book on its binding says why, under its title (2026-12-16)', async () => {
  useLibrary.setState({ coverOutcomes: { f1: 'notFound' } });
  await renderBook('f1');
  expect(screen.getByTestId('binding-why')).toHaveTextContent(
    'Open Library has no cover under this title. Adding the ISBN in Edit book may help.',
  );
});

test('a book with a cover says nothing about it', async () => {
  await renderBook('r1');
  expect(screen.queryByTestId('binding-why')).toBeNull();
});

test('Change Page… sets the page you are on, and History opens a session (1.1)', async () => {
  const setPage = jest.fn(async () => {});
  useLogPage.setState({ open: null });
  useLibrary.setState({
    setPage,
    sessions: [
      {
        id: 's1',
        bookId: 'r1',
        startPage: 0,
        endPage: 290,
        minutes: 20,
        endedAt: 1,
        source: 'manual' as const,
        notes: {
          chapter: null,
          feeling: null,
          note: null,
          quote: null,
          quotePage: null,
        },
      },
    ],
  });
  await renderBook('r1');
  await choose('Change page…');
  await act(() => fireEvent.changeText(screen.getByLabelText('Page'), '301'));
  await act(() => fireEvent.press(screen.getByText('Save')));
  expect(screen.getByText('Type a page from 0 to 300.')).toBeTruthy();
  expect(setPage).not.toHaveBeenCalled();
  await act(() => fireEvent.changeText(screen.getByLabelText('Page'), '40'));
  await act(() => fireEvent.press(screen.getByText('Save')));
  expect(setPage).toHaveBeenCalledWith('r1', 40);

  await act(() => fireEvent.press(screen.getByText('Pages 0–290')));
  expect(useLogPage.getState().open).toMatchObject({
    as: { mode: 'edit', session: { id: 's1' } },
  });
  await act(() => useLogPage.setState({ open: null }));
});

test('the story of the book sits above its numbers (1.1)', async () => {
  const at = Date.now() - 3 * 86_400_000;
  const session = (id: string, startPage: number, endedAt: number) => ({
    id,
    bookId: 'r1',
    startPage,
    endPage: startPage + 20,
    minutes: 30,
    endedAt,
    source: 'timer' as const,
    notes: {
      chapter: null,
      feeling: null,
      note: null,
      quote: null,
      quotePage: null,
    },
  });
  useLibrary.setState({
    sessions: [session('s1', 0, at), session('s2', 20, at + 86_400_000)],
  });
  await renderBook('r1');
  const headers = screen
    .getAllByRole('header')
    .map(node => node.props.children)
    .filter(text => typeof text === 'string');
  expect(headers.indexOf("This book's story")).toBeGreaterThanOrEqual(0);
  expect(headers.indexOf("This book's story")).toBeLessThan(
    headers.indexOf('This book'),
  );
});

describe('your copy (1.2, F27)', () => {
  const MINE = 'data:image/jpeg;base64,/9j/MINE';
  const OTHER = 'data:image/jpeg;base64,/9j/OTHER';
  const own = (front: string | null) => ({
    bookId: 'r1',
    front,
    frontSource: 'guess' as const,
    spine: null,
    back: null,
    cameFrom: null,
    condition: null,
    updatedAt: 1,
  });
  const show = (worn: string, owned = true) => {
    useLibrary.setState({
      books: [book('r1', { owned })],
      covers: { r1: worn },
    });
    useBookCopies.setState({
      copies: { r1: own(MINE) },
      load: jest.fn(async () => {}),
    });
  };
  const button = () =>
    screen.queryByRole('button', { name: "Put on your copy's cover" });

  test('with another cover on, the round button puts the copy’s cover on', async () => {
    const keepWorn = jest.fn(async () => {});
    useUnlocks.setState({ keepWorn });
    show(OTHER);
    await renderBook('r1');
    await act(async () => {
      fireEvent.press(button()!);
    });
    expect(keepWorn).toHaveBeenCalledWith('r1', OTHER);
    expect(editBook).toHaveBeenCalledWith('r1', expect.anything(), MINE);
  });

  test('with its own cover on there is no button, and a tap opens your copy', async () => {
    show(MINE);
    await renderBook('r1');
    expect(button()).toBeNull();
    await act(async () => {
      fireEvent(screen.getByLabelText('Book r1, cover'), 'accessibilityTap');
    });
    expect(navigate).toHaveBeenCalledWith('Copy', { id: 'r1' });
    expect(screen.queryByTestId('cover-display')).toBeNull();
  });

  test('a missing photo shows on the round button and beside the 3D book', async () => {
    show(OTHER);
    await renderBook('r1');
    expect(screen.getByTestId('copy-photos-missing')).toBeTruthy();
    await act(async () => show(MINE));
    expect(
      screen.getByRole('button', { name: 'Front, spine and back missing' }),
    ).toBeTruthy();
    const whole = {
      ...own(MINE),
      frontSource: 'photo' as const,
      spine: MINE,
      back: MINE,
    };
    await act(async () => useBookCopies.setState({ copies: { r1: whole } }));
    expect(screen.queryByLabelText(/missing$/)).toBeNull();
    await act(async () => {
      show(OTHER);
      useBookCopies.setState({ copies: { r1: whole } });
    });
    expect(button()).toBeTruthy();
    expect(screen.queryByTestId('copy-photos-missing')).toBeNull();
  });

  test('a book that is not owned never asks for photos', async () => {
    show(MINE, false);
    await renderBook('r1');
    expect(screen.queryByLabelText(/missing$/)).toBeNull();
  });

  test('it is drawn in 3D while it wears its own cover, and flat in any other', async () => {
    show(MINE);
    await renderBook('r1');
    expect(screen.getByTestId('book-3d')).toBeTruthy();
    await act(async () => show(OTHER));
    expect(screen.queryByTestId('book-3d')).toBeNull();
    expect(screen.getByLabelText('Book r1, cover')).toBeTruthy();
  });

  test('its pages open over the book view, and Back closes them', async () => {
    show(MINE);
    await renderBook('r1');
    expect(
      screen.getByText('Drag to turn it. Tap the pages to open it.'),
    ).toBeTruthy();
    await act(async () => {
      fireEvent(
        screen.getByLabelText('Book r1, cover'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'pages' } },
      );
    });
    expect(await screen.findByTestId('inside-copy')).toBeTruthy();
    expect(screen.getByText('Where it came from')).toBeTruthy();
    expect(navigate).not.toHaveBeenCalledWith('Copy', expect.anything());
  });

  test('a book not marked as owned has neither', async () => {
    show(OTHER, false);
    await renderBook('r1');
    expect(button()).toBeNull();
    await act(async () => {
      fireEvent(screen.getByLabelText('Book r1, cover'), 'accessibilityTap');
    });
    expect(navigate).not.toHaveBeenCalledWith('Copy', expect.anything());
  });

  test('a borrowed book is its lender’s copy in 3D, and its cover can’t be changed', async () => {
    show(OTHER, false);
    useLibrary.setState({
      books: [book('r1', { borrowed: true, lentCover: true })],
    });
    useUnlocks.setState({
      loaded: true,
      editions: { r1: [{ editionKey: 'e1', coverId: 1, year: 1999 }] },
    });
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
    await renderBook('r1');
    expect(screen.getByTestId('book-3d')).toBeTruthy();
    expect(screen.getByLabelText("Jonah's copy")).toBeTruthy();
    expect(button()).toBeNull();
    expect(screen.queryByText(/Find more covers/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lend Book r1' })).toBeNull();
    await act(async () => {
      fireEvent(screen.getByLabelText('Book r1, cover'), 'accessibilityTap');
    });
    expect(navigate).toHaveBeenCalledWith('LentCopy', {
      id: 'r1',
      loanId: 'L1',
    });
    await act(() =>
      fireEvent.press(screen.getByRole('button', { name: 'Edit Book r1' })),
    );
    expect(screen.queryByText('Mark as owned')).toBeNull();

    // Back with Jonah: the same cover, flat.
    await act(async () => useLoans.setState({ loans: [] }));
    expect(screen.queryByTestId('book-3d')).toBeNull();
    expect(screen.queryByText(/Find more covers/)).toBeNull();
    expect(screen.queryByLabelText("Jonah's copy")).toBeNull();
  });

  test('in the carousel the button sits on another cover, not on the copy’s own', async () => {
    show(OTHER);
    useUnlocks.setState({
      loaded: true,
      editions: { r1: [{ editionKey: 'e1', coverId: 1, year: 1999 }] },
      unlocks: [
        {
          bookId: 'r1',
          coverId: null,
          tier: null,
          readNumber: 1,
          unlockedAt: 1,
          image: MINE,
        },
      ],
    });
    await renderBook('r1');
    expect(button()).toBeTruthy();
    await act(async () => {
      fireEvent(
        screen.getByLabelText('Editions of Book r1'),
        'accessibilityAction',
        { nativeEvent: { actionName: 'decrement' } },
      );
    });
    expect(button()).toBeNull();
  });
});

describe('a Stoddle pick (1.2)', () => {
  const quoted = QUOTED_PICKS[0]!;
  const pick = (over: Partial<LibraryBook> = {}) =>
    book('p1', {
      status: 'want',
      pick: true,
      stoddle: 'shelf',
      title: quoted.title,
      author: quoted.author,
      totalPages: quoted.totalPages,
      importKey: pickKey(quoted),
      ...over,
    });
  const show = async (over?: Partial<LibraryBook>) => {
    useLibrary.setState({
      books: [pick(over)],
      covers: { p1: 'data:image/jpeg;base64,/9j/PICK' },
    });
    await renderBook('p1');
  };

  test('is a 3D book, labelled a pick, that opens to its line and takes no pages', async () => {
    await show();
    expect(screen.getByTestId('book-3d')).toBeTruthy();
    expect(screen.getByText('Stoddle pick')).toBeTruthy();
    expect(screen.queryByText('Owned')).toBeNull();
    await act(async () => {
      fireEvent(screen.getByTestId('book-3d'), 'accessibilityTap');
      await new Promise<void>(done => setTimeout(done, 900));
    });
    // Never the flat, full-size cover.
    expect(screen.queryByRole('button', { name: /full size/ })).toBeNull();
    expect(screen.getByTestId('inside-copy')).toBeTruthy();
    expect(screen.getByText(quoted.where)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a page' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit page' })).toBeNull();
  });

  test('can not be lent, owned or shared', async () => {
    await show();
    expect(screen.queryByRole('button', { name: /^Lend / })).toBeNull();
    await act(() =>
      fireEvent.press(
        screen.getByRole('button', { name: `Edit ${quoted.title}` }),
      ),
    );
    expect(screen.queryByText('Mark as owned')).toBeNull();
    expect(screen.queryByText('Share with a circle…')).toBeNull();
    // On the picks' own shelf, Want to read is somewhere to move it to.
    expect(screen.getByText('Stoddle picks')).toBeTruthy();
  });

  test('stays a pick once it is read', async () => {
    await show({ status: 'reading', pick: undefined, stoddle: 'spread' });
    expect(screen.getByText('Stoddle pick')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start reading' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open the book' })).toBeNull();
  });
});

test('a swipe in from the left edge goes back, and from the full-size cover only puts it back', async () => {
  await renderBook('r1');
  goBack.mockClear();
  await swipeBack('book-view');
  expect(goBack).toHaveBeenCalledTimes(1);
  await tapCover(screen.getByLabelText('Book r1, cover'));
  await swipeBack('cover-display');
  await act(() => new Promise<void>(done => setTimeout(done, 600)));
  expect(screen.queryByTestId('cover-display')).toBeNull();
  expect(goBack).toHaveBeenCalledTimes(1);
});
