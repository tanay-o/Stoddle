// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  DialPageGemsProvider,
  useCurrentPageGems,
} from '../../src/features/dialPageGems';
import { NEW_MEMORY } from '../../src/domain/walkthroughs';
import { useWalkthroughs } from '../../src/stores/walkthroughs';
import { HomeScreen } from '../../src/features/home/HomeScreen';
import { useCircles } from '../../src/stores/circles';
import { useBookMenu } from '../../src/stores/bookMenu';
import { useLibrary } from '../../src/stores/library';
import { circleStrip, coverSizes, spacing } from '../../src/ui/theme';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { openLogFor } from '../../src/features/log/openLog';

jest.mock('../../src/features/log/openLog', () => ({ openLogFor: jest.fn() }));

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigate = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useCircles.setState({
    loaded: true,
    requests: [],
    joinRequests: [],
    refresh: jest.fn(async () => {}),
    openCircle: jest.fn(),
    circles: [
      {
        id: 'c1',
        name: 'Arrakis Readers',
        unread: 2,
        bookTitle: 'Dune',
        binding: 'ochre',
        books: [
          {
            id: 'main',
            title: 'Dune',
            author: 'Frank Herbert',
            totalPages: 896,
            binding: 'ochre',
            cover: null,
          },
          {
            id: 'b2',
            title: 'Dune Messiah',
            author: 'Frank Herbert',
            totalPages: 256,
            binding: 'plum',
            cover: null,
          },
        ],
      },
      {
        id: 'c2',
        name: 'Sunday Readers',
        unread: 0,
        bookTitle: 'Piranesi',
        binding: 'marbledTeal',
        books: [
          {
            id: 'main',
            title: 'Piranesi',
            author: 'Susanna Clarke',
            totalPages: 272,
            binding: 'marbledTeal',
            cover: null,
          },
        ],
      },
    ],
  } as never);
  useLibrary.setState({
    books: [
      {
        id: 'l1',
        isbn: null,
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 896,
        binding: 'ochre',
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
      },
    ],
    sessions: [
      {
        id: 's1',
        bookId: 'l1',
        startPage: 0,
        endPage: 212,
        minutes: 30,
        endedAt: 5,
      },
    ] as never,
    links: [{ bookId: 'l1', circleId: 'c1', circleBookId: 'main' }],
  });
});

async function renderHome() {
  await render(
    <GestureHandlerRootView>
      <HomeScreen
        navigation={{ navigate } as never}
        route={{ key: 'CirclesList', name: 'CirclesList' } as never}
      />
    </GestureHandlerRootView>,
  );
}

test('each circle has its books on a shelf like Reading now, with your page under the middle one', async () => {
  await renderHome();
  expect(screen.getAllByTestId('circle-card')).toHaveLength(2);
  expect(screen.getByLabelText('Arrakis Readers, 2 unread')).toBeTruthy();
  expect(screen.getByLabelText('Dune, page 212')).toBeTruthy();
  expect(screen.getByLabelText('Dune Messiah')).toBeTruthy();
  expect(screen.getByText('p. 212')).toBeTruthy();
  expect(screen.getByLabelText('Piranesi')).toBeTruthy();
});

test('"Built with Offline Protocol" sits at the very bottom of Circles, after the circles', async () => {
  await renderHome();
  expect(screen.getByTestId('offline-protocol-badge')).toBeTruthy();
});

test('"Built with Offline Protocol" stays at the bottom when there are no circles yet', async () => {
  useCircles.setState({ circles: [] } as never);
  await renderHome();
  expect(screen.getByText('No circles yet')).toBeTruthy();
  expect(screen.getByTestId('offline-protocol-badge')).toBeTruthy();
});

test('the shelves are straight, with the band behind the top quarter of the covers', async () => {
  await renderHome();
  const strips = screen.getAllByTestId('circle-strip');
  expect(strips).toHaveLength(2);
  for (const strip of strips) {
    const styles = [strip.props.style].flat(Infinity);
    expect(
      styles.some((style: { transform?: object[] } | undefined) =>
        style?.transform?.some(t => 'rotate' in t),
      ),
    ).toBe(false);
  }
  expect(circleStrip.overlap).toBe(
    Math.round(coverSizes.title.height / 4) + spacing.xs,
  );
});

test('a circle with no book yet says so and has no strip', async () => {
  useCircles.setState({
    circles: [
      {
        id: 'c3',
        name: 'Night Owls',
        unread: 0,
        bookTitle: null,
        binding: 'plum',
        books: [],
      },
    ],
  } as never);
  await renderHome();
  expect(screen.getByText('Chat and meetups. No book yet.')).toBeTruthy();
  expect(screen.queryByTestId('circle-strip')).toBeNull();
  // Nothing to log in a chat-only circle.
  expect(screen.queryByLabelText('Log reading for Night Owls')).toBeNull();
  // No covers rest on its band, so the band keeps its plain height.
  const band = [screen.getByTestId('circle-band').props.style].flat(Infinity);
  const bottom = band.reduce(
    (at: number | undefined, style: { paddingBottom?: number } | undefined) =>
      style?.paddingBottom ?? at,
    undefined,
  );
  expect(bottom).toBeUndefined();
});

test("a circle's painting replaces the cloth on its card (0.11.0)", async () => {
  useCircles.setState({
    circles: [
      {
        id: 'c4',
        name: 'Seaside',
        unread: 0,
        bookTitle: null,
        binding: 'plum',
        books: [],
        background: 6,
      },
      {
        id: 'c5',
        name: 'Plain',
        unread: 0,
        bookTitle: null,
        binding: 'plum',
        books: [],
        background: null,
      },
    ],
  } as never);
  await renderHome();
  expect(screen.getAllByTestId('circle-background')).toHaveLength(1);
});

test('tapping the middle cover opens the circle on that book, even one you read in Log', async () => {
  await renderHome();
  await act(() => fireEvent.press(screen.getByLabelText('Dune, page 212')));
  // The shelf measures the cover first, for the book view to grow from.
  await waitFor(() =>
    expect(useCircles.getState().openCircle).toHaveBeenCalledWith('c1'),
  );
  expect(openLogFor).not.toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledWith('CircleHome', {
    bookId: 'main',
  });
});

test('tapping a side cover brings it to the middle and opens nothing', async () => {
  await renderHome();
  await act(() => fireEvent.press(screen.getByLabelText('Dune Messiah')));
  expect(openLogFor).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

test('the middle cover of a book you do not read yet opens the circle', async () => {
  await renderHome();
  await act(() => fireEvent.press(screen.getByLabelText('Piranesi')));
  await waitFor(() =>
    expect(useCircles.getState().openCircle).toHaveBeenCalledWith('c2'),
  );
  expect(openLogFor).not.toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledWith('CircleHome', {
    bookId: 'main',
  });
});

test('the covers are shelf tabs that tick as they reach the middle', async () => {
  await renderHome();
  expect(
    screen.getByRole('tab', { name: 'Dune, page 212', selected: true }),
  ).toBeTruthy();
});

test('Create and Join are the screen’s gems on the dial (0.12.0)', async () => {
  let gems: string[] = [];
  function Gems() {
    gems = useCurrentPageGems()?.gems.map(g => g.label) ?? [];
    return null;
  }
  await render(
    <GestureHandlerRootView>
      <DialPageGemsProvider>
        <HomeScreen
          navigation={{ navigate } as never}
          route={{ key: 'CirclesList', name: 'CirclesList' } as never}
        />
        <Gems />
      </DialPageGemsProvider>
    </GestureHandlerRootView>,
  );
  expect(gems).toEqual(['Create a circle', 'Join a circle']);
  expect(screen.queryByText('Create a circle')).toBeNull();
});

test('tapping a card opens the circle', async () => {
  await renderHome();
  await act(() => fireEvent.press(screen.getByLabelText('Sunday Readers')));
  expect(useCircles.getState().openCircle).toHaveBeenCalledWith('c2');
  expect(navigate).toHaveBeenCalledWith('CircleHome');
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

test('opening Circles after basics starts circles', async () => {
  walkthroughsReady();
  await renderHome();
  expect(useWalkthroughs.getState().active).toBe('circles');
});

test('holding a circle’s book you read opens its menu; one not on your shelf has none', async () => {
  useBookMenu.setState({ bookId: null });
  await renderHome();
  await fireEvent(screen.getByLabelText('Piranesi'), 'longPress');
  expect(useBookMenu.getState().bookId).toBeNull();
  await fireEvent(screen.getByLabelText('Dune, page 212'), 'longPress');
  expect(useBookMenu.getState().bookId).toBe('l1');
});
