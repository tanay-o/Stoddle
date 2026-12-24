// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view with the real nav dial over it, as in the app: its gems rest round the dial as soon
 * as it opens, without holding anything.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { LibraryBook } from '../../src/domain/library';
import { NavDial } from '../../src/features/NavDial';
import { DialPageGemsProvider } from '../../src/features/dialPageGems';
import {
  BookScreen,
  resetBookViewLookups,
} from '../../src/features/log/BookScreen';
import { BOOK_VIEW_OPTIONS } from '../../src/features/log/bookViewOptions';
import type { TabName } from '../../src/features/tabBadges';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';
import { useUnlocks } from '../../src/stores/unlocks';
import { MEASURE_GIVE_UP_MS } from '../../src/ui/measure';

const NAMES: TabName[] = ['Log', 'Circles', 'Me'];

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

beforeEach(() => {
  resetBookViewLookups();
  useUnlocks.getState().reset();
  useAppearance.setState({ internet: 'never' });
  useLibrary.setState({
    books: [book],
    sessions: [],
    links: [],
    covers: {},
    details: {},
    selectedId: 'r1',
    loaded: true,
  });
});

/** The tabs' dial as the tab navigator draws it, on Log, over the book view. */
async function renderBookUnderDial() {
  const routes = NAMES.map(name => ({ key: `${name}-key`, name }));
  const tabProps = {
    state: {
      key: 'tabs-key',
      index: 0,
      routes,
      routeNames: NAMES,
      type: 'tab',
      stale: false,
      history: [],
      preloadedRouteKeys: [],
    },
    navigation: { emit: jest.fn(() => ({})), dispatch: jest.fn() },
    descriptors: Object.fromEntries(routes.map(r => [r.key, { options: {} }])),
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as BottomTabBarProps;
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 34 },
      }}
    >
      <GestureHandlerRootView>
        <DialPageGemsProvider>
          <BookScreen
            navigation={
              {
                navigate: jest.fn(),
                popTo: jest.fn(),
                canGoBack: () => true,
                goBack: jest.fn(),
                isFocused: () => true,
                addListener: () => () => {},
                dispatch: jest.fn(),
              } as any
            }
            route={{ params: { id: 'r1' } } as any}
          />
          <NavDial {...tabProps} badges={{}} plays={{}} />
        </DialPageGemsProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  await act(
    () =>
      new Promise<void>(done => setTimeout(done, 2 * MEASURE_GIVE_UP_MS + 50)),
  );
}

test("the book's gems rest round the dial as soon as the book opens, with the dial at rest", async () => {
  await renderBookUnderDial();
  // The dial is there, closed: nothing is held and the tabs are not out.
  expect(screen.getByLabelText('Pages')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Circles' })).toBeNull();
  for (const label of ['Log reading', 'Edit Dune', 'Move Dune to…']) {
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
  }
});

test('the book view opens inside the Log tab, so the dial stays drawn over it on iPhone too', () => {
  // `transparentModal` is a full-screen native modal on iOS (OverFullScreen), presented above the
  // whole window and so above the tab navigator's dial. The contained one stays in Log's stack.
  expect(BOOK_VIEW_OPTIONS.presentation).toBe('containedTransparentModal');
  expect(BOOK_VIEW_OPTIONS.headerShown).toBe(false);
  // Else the stack's paper hides Shelf before the page has faded in.
  expect(BOOK_VIEW_OPTIONS.contentStyle.backgroundColor).toBe('transparent');
});
