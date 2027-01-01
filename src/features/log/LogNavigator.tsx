// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { Rect } from '../../domain/coverFlight';
import { useNavigationStyles } from '../../ui/navigation';
import { AddBookScreen } from './AddBookScreen';
import { BookPreviewScreen } from './BookPreviewScreen';
import { BookScreen } from './BookScreen';
import { CoverPullScreen } from './CoverPullScreen';
import {
  BOOK_VIEW_OPTIONS,
  COPY_OPTIONS,
  COPY_PICKS_OPTIONS,
  EDIT_BOOK_OPTIONS,
  LENT_COPY_OPTIONS,
} from './bookViewOptions';
import { CopyPicksScreen } from './CopyPicksScreen';
import { CopyScreen } from './CopyScreen';
import { LentCopyScreen } from './LentCopyScreen';
import { EditBookScreen } from './EditBookScreen';
import { ImportScreen } from './ImportScreen';
import { PasteListScreen } from './PasteListScreen';
import { LogScreen } from './LogScreen';
import { PileScreen } from './PileScreen';
import { PICKS_TITLE, PILE_TITLES } from './piles';
import type { BookStatus } from '../../domain/library';
import { useLists } from '../../stores/lists';
import { ScanBookScreen } from './ScanBookScreen';
import { ScannedBookScreen } from './ScannedBookScreen';
import { afterScan } from './afterScan';
import type { NewBook } from './useAddBook';
import { SearchScreen } from './SearchScreen';
import { LendScreen } from '../loans/LendScreen';
import type { LendParams } from '../loans/LendScreen';
import { NotificationsScreen } from '../notices/NotificationsScreen';
import { BloomScreen } from '../me/BloomScreen';
import { BloomListScreen } from '../me/bloom/BloomListScreen';
import {
  BLOOM_OPTIONS,
  OVER_THE_BOOK,
  bloomListOptions,
} from '../me/bloom/bloomOptions';
import type { BloomParams } from '../me/bloom/bloomOptions';

/** What the add-book form starts with: a scanned ISBN, and anything the lookup found. */
export interface BookDraft {
  isbn?: string;
  title?: string;
  author?: string;
  totalPages?: number;
  /** The cover the lookup found, as a `data:` URI. */
  cover?: string;
  /** Its front as the reader just photographed it, to be kept as their copy's (2026-12-30). */
  front?: string;
  /** The reader has checked the title and author, so none missing is asked for again. */
  checked?: boolean;
  /** Why the details are empty, shown under the form. */
  note?: string;
  /** Filled in by an Open Library lookup the reader agreed to. */
  lookedUp?: boolean;
  /** The edition's Open Library cover id, from the lookup: lending sends it with a loan. */
  coverId?: number;
  /** Its Open Library work ID, from Search (1.2). */
  olWork?: string;
  /** The shelf chosen for it in Search's preview (1.2); Reading now if left out. */
  status?: BookStatus;
  /** The shelf the book scanned before it went on, ticked in the menu. */
  lastShelf?: BookStatus;
}

/** A scanned book whose title and author are known, on its way to the shelf (1.2). */
export type ScannedBook = NewBook & {
  isbn: string;
  lastShelf?: BookStatus;
  /** The front, already photographed (2026-12-30). */
  front?: string;
};

export type LogParams = BloomParams & {
  /** `scrollTop` brings Log back to its top, where the chosen book shows. */
  LogHome: { scrollTop?: number } | undefined;
  AddBook: BookDraft | undefined;
  /** Search (F25, 1.2), with the words already typed in Add a book. Nothing is sent until Search. */
  Search: { query?: string } | undefined;
  /** One of Search's results, by its `hitKey`. */
  BookPreview: { key: string };
  /**
   * `cover` opens the Change Cover choices straight away (the book view's No Cover Found);
   * `focus: 'pages'` puts the cursor in Pages (Log's Add the page count), `'copy'` starts at Your
   * copy.
   */
  EditBook: { id: string; cover?: boolean; focus?: 'pages' | 'copy' };
  /** Your copy of a book you own (1.2, F27), over the book view. */
  Copy: { id: string };
  /** A borrowed copy; with no loan, the pages the reader added to one that has gone back. */
  LentCopy: { id: string; loanId: string | null };
  /** Which of its quotes or words are pages of the copy (1.2). */
  CopyPicks: { id: string; what: 'quotes' | 'words' };
  Import: undefined;
  /** Import a library's Paste a list (1.1), and the books found for it. */
  PasteList: undefined;
  ScanBook: { lastShelf?: BookStatus } | undefined;
  /** A book just scanned: its photos, then its shelf (1.2). */
  ScannedBook: ScannedBook;
  /** Lend a book to a friend (2026-12-02): scan the copy, pick the friend, Return by. */
  Lend: LendParams;
  /** See all: one pile's books, one of your lists' (0.10.0), or the Stoddle picks shelf's (1.2). */
  Pile: { status: BookStatus } | { listId: string } | { picks: true };
  /** The book view; `from` is where the tapped cover sat in the window, for it to grow from. */
  Book: { id: string; from?: Rect | null };
  /** Opening a cover, over the book view; `from` is where the book's cover sits in the window. */
  CoverPull: {
    id: string;
    from?: Rect | null;
    /** The 3D copy stands beside the cover, so the other covers are further off. */
    copyBeside?: boolean;
  };
  /** The bell's list (0.12.0): everything waiting for you. */
  Notifications: undefined;
};

const Stack = createNativeStackNavigator<LogParams>();

export function LogNavigator() {
  const { stackScreenOptions, solidHeader } = useNavigationStyles();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen
        name="LogHome"
        component={LogScreen}
        // No bar: Log scrolls the full height of the screen, under the status bar.
        options={{ title: 'Shelf', headerShown: false }}
      />
      <Stack.Screen
        name="AddBook"
        component={AddBookScreen}
        options={{ ...solidHeader, title: 'Add a book' }}
      />
      <Stack.Screen
        name="Search"
        component={SearchScreen}
        options={{ ...solidHeader, title: 'Search' }}
      />
      <Stack.Screen
        name="BookPreview"
        component={BookPreviewScreen}
        options={{ title: 'Book' }}
      />
      <Stack.Screen
        name="CoverPull"
        component={CoverPullScreen}
        // Over the book view, which stays drawn underneath as this page comes and goes.
        options={{
          headerShown: false,
          presentation: 'transparentModal',
          contentStyle: { backgroundColor: 'transparent' },
          animation: 'none',
          gestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="EditBook"
        component={EditBookScreen}
        options={EDIT_BOOK_OPTIONS}
      />
      <Stack.Screen name="Copy" component={CopyScreen} options={COPY_OPTIONS} />
      <Stack.Screen
        name="LentCopy"
        component={LentCopyScreen}
        options={LENT_COPY_OPTIONS}
      />
      <Stack.Screen
        name="CopyPicks"
        component={CopyPicksScreen}
        options={COPY_PICKS_OPTIONS}
      />
      <Stack.Screen name="Import" options={{ title: 'Import your books' }}>
        {({ navigation }) => (
          <ImportScreen onPaste={() => navigation.navigate('PasteList')} />
        )}
      </Stack.Screen>
      {/* The bar is solid: the list ends under it, not behind it. */}
      <Stack.Screen
        name="PasteList"
        component={PasteListScreen}
        options={{ ...solidHeader, title: 'Which books?' }}
      />
      <Stack.Screen
        name="Lend"
        options={{ ...solidHeader, title: 'Lend a book' }}
      >
        {({ navigation, route }) => (
          <LendScreen
            params={route.params}
            onDone={() => navigation.goBack()}
            onAddFirst={draft => {
              const next = afterScan(draft);
              if (next.screen === 'ScannedBook')
                navigation.replace(next.screen, next.params);
              else navigation.replace(next.screen, next.params);
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="ScanBook"
        component={ScanBookScreen}
        options={{ ...solidHeader, title: 'Scan a book' }}
      />
      <Stack.Screen
        name="ScannedBook"
        component={ScannedBookScreen}
        options={{ ...solidHeader, title: 'Found it' }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ title: 'Notifications' }}
      />
      <Stack.Screen
        name="Bloom"
        options={{ ...BLOOM_OPTIONS, ...OVER_THE_BOOK }}
      >
        {props => <BloomScreen {...props} over />}
      </Stack.Screen>
      <Stack.Screen
        name="BloomList"
        options={props => ({ ...bloomListOptions(props), ...OVER_THE_BOOK })}
      >
        {props => <BloomListScreen {...props} over />}
      </Stack.Screen>
      <Stack.Screen
        name="Book"
        component={BookScreen}
        options={BOOK_VIEW_OPTIONS}
      />
      <Stack.Screen
        name="Pile"
        component={PileScreen}
        options={({ route }) => ({
          title:
            'status' in route.params
              ? PILE_TITLES[route.params.status]
              : 'picks' in route.params
              ? PICKS_TITLE
              : useLists
                  .getState()
                  .lists.find(
                    l =>
                      'listId' in route.params && l.id === route.params.listId,
                  )?.name ?? 'List',
        })}
      />
    </Stack.Navigator>
  );
}
