// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Search (F25, 1.2, user's request): your own shelf as you type, which sends nothing, then any book
 * on Open Library once you tap Search, five at a time with their covers. Nearing the end of the
 * list brings the next five. A result opens its preview, or your copy when you have it.
 */
import React, {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  FlatList,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bookLookup } from '../../data/bookLookup';
import { bindingForTitle } from '../../domain/bindings';
import type { SearchHit } from '../../domain/bookLookup';
import {
  SHELF_MATCHES,
  hitKey,
  ownCopy,
  shelfMatches,
} from '../../domain/bookSearch';
import { toIsbn13 } from '../../domain/isbn';
import type { LibraryBook } from '../../domain/library';
import { lentOut } from '../../domain/loans';
import { lookupErrorText } from '../../domain/lookupErrorText';
import { LIBRARY_NAMES } from '../../domain/otherLibraries';
import { useBookSearch } from '../../stores/bookSearch';
import { pageOf, useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { useOtherLibraries } from '../../stores/otherLibraries';
import { useSyncHealth } from '../../stores/syncHealth';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { ChevronRightIcon, SearchIcon } from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import { Skeleton, SkeletonLine } from '../../ui/Skeleton';
import {
  coverSizes,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import {
  FIND_CONSENT,
  confirmLookup,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';
import { goTo } from '../navigationRef';
import type { LogParams } from './LogNavigator';
import { LENT_TITLE, PILE_TITLES } from './piles';
import { holdBook } from '../holdBook';

type Props = NativeStackScreenProps<LogParams, 'Search'>;

/** How near the end of the list, in screens, the next five are asked for. */
const NEAR_END = 0.2;

/** The list: a heading, a book of yours, Show all, or a result. One list, so a long one is quick. */
type Item =
  | { kind: 'head'; key: string; text: string; spaced: boolean }
  | {
      kind: 'mine';
      key: string;
      book: LibraryBook;
      first: boolean;
      last: boolean;
    }
  | { kind: 'all'; key: string }
  | {
      kind: 'hit';
      key: string;
      hit: SearchHit;
      /** The library it came from, when that isn't Open Library. */
      from: string | null;
      first: boolean;
      last: boolean;
    };

/** "1969 · 279 pages": what tells one edition's row from another's. */
export function hitLine(hit: SearchHit): string {
  return [hit.year, hit.totalPages ? `${hit.totalPages} pages` : null]
    .filter(Boolean)
    .join(' · ');
}

/** "Reading now · page 212 of 604", or only the shelf. */
function shelfLine(book: LibraryBook, lent: boolean): string {
  if (lent) return LENT_TITLE;
  const shelf = PILE_TITLES[book.status];
  return book.status === 'reading' && book.totalPages > 0
    ? `${shelf} · page ${pageOf(book)} of ${book.totalPages}`
    : shelf;
}

export function SearchScreen({ navigation, route }: Props) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const mist = useMistScroll();
  const consent = useLookupConsent();
  const books = useLibrary(state => state.books);
  const libraryCovers = useLibrary(state => state.covers);
  const loans = useLoans(state => state.loans);
  const isLent = (id: string) =>
    lentOut(loans, books).some(({ book }) => book.id === id);
  const {
    asked,
    hits,
    others,
    asking: elsewhere,
    covers,
    loading,
    error,
    done,
    cut,
    waits,
  } = useBookSearch();
  const told = useOtherLibraries(state => state.told === true);
  const [query, setQuery] = useState(route.params?.query ?? '');
  const [offline, setOffline] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const asking = useRef(false);
  const never = consent.choice === 'never';

  // The results are only for this page: closing it lets them go.
  useEffect(() => () => useBookSearch.getState().leave(), []);

  // Typing stays quick over a big library: the matches follow a moment later.
  const typed = useDeferredValue(query);
  const mine = useMemo(() => shelfMatches(books, typed), [books, typed]);
  const shownMine = showAll ? mine : mine.slice(0, SHELF_MATCHES);

  /** Which results are on your shelf, each worked out once for a library. */
  const copies = useRef({ books, of: new Map<string, LibraryBook | null>() });
  if (copies.current.books !== books) copies.current = { books, of: new Map() };
  const copyOf = (hit: SearchHit) => {
    const { of } = copies.current;
    const key = hitKey(hit);
    let copy = of.get(key);
    if (copy === undefined) {
      copy = ownCopy(books, hit);
      of.set(key, copy);
    }
    return copy;
  };

  /** Asks Open Library, once online and allowed. One yes covers this whole search. */
  async function go() {
    if (query.trim() === '' || asking.current) return;
    Keyboard.dismiss();
    setOffline(false);
    if (never) return;
    asking.current = true;
    try {
      const online = await bookLookup()
        .online()
        .catch(() => false);
      if (!online) {
        useBookSearch.getState().leave();
        setOffline(true);
        return;
      }
      if (!(await confirmLookup(consent, FIND_CONSENT))) return;
      await useBookSearch.getState().search(query);
    } finally {
      asking.current = false;
    }
  }
  const search = () => {
    go().catch(failure => console.warn('[search]', failure));
  };

  function clear() {
    setQuery('');
    setOffline(false);
    useBookSearch.getState().leave();
  }

  const openBook = useCallback(
    (id: string) => navigation.navigate('Book', { id }),
    [navigation],
  );
  const openHit = useCallback(
    (key: string) => navigation.navigate('BookPreview', { key }),
    [navigation],
  );

  const none = asked !== null && done && hits.length === 0;
  const nothing = none && elsewhere !== 'loading' && others.length === 0;
  // Words changed since: say which ones the results are for.
  const resultsFor =
    asked !== null && asked !== query.trim() ? ` for “${asked}”` : '';

  /** The form, for a book Search can't bring, with the words typed here as its title. */
  const words = query.trim();
  const fillIn = (
    <Button
      title="Fill it in yourself"
      variant="plain"
      onPress={() =>
        navigation.popTo(
          'AddBook',
          words !== '' && !toIsbn13(words) ? { title: words } : undefined,
        )
      }
    />
  );

  const items: Item[] = [];
  if (mine.length > 0) {
    items.push({
      kind: 'head',
      key: 'head:mine',
      text: 'On your shelf',
      spaced: false,
    });
    const all = shownMine.length === mine.length;
    shownMine.forEach((book, i) =>
      items.push({
        kind: 'mine',
        key: `mine:${book.id}`,
        book,
        first: i === 0,
        last: all && i === shownMine.length - 1,
      }),
    );
    if (!all) items.push({ kind: 'all', key: 'all' });
  }
  if (hits.length > 0 || loading)
    items.push({
      kind: 'head',
      key: 'head:found',
      text: `From Open Library${resultsFor}`,
      spaced: mine.length > 0,
    });
  hits.forEach((hit, i) =>
    items.push({
      kind: 'hit',
      key: `hit:${hitKey(hit)}`,
      hit,
      from: null,
      first: i === 0,
      last: i === hits.length - 1 && !loading,
    }),
  );
  if (others.length > 0)
    items.push({
      kind: 'head',
      key: 'head:others',
      text: `From other libraries${resultsFor}`,
      spaced: mine.length + hits.length > 0,
    });
  others.forEach((hit, i) =>
    items.push({
      kind: 'hit',
      key: `other:${hitKey(hit)}`,
      hit,
      from: LIBRARY_NAMES[hit.source],
      first: i === 0,
      last: i === others.length - 1,
    }),
  );

  function renderItem(item: Item) {
    switch (item.kind) {
      case 'head':
        return (
          <Text
            style={[styles.header, item.spaced && styles.spaced]}
            accessibilityRole="header"
          >
            {item.text}
          </Text>
        );
      case 'mine':
        return (
          <BookRow
            id={item.book.id}
            title={item.book.title}
            author={item.book.author}
            line={shelfLine(item.book, isLent(item.book.id))}
            image={libraryCovers[item.book.id] ?? null}
            binding={item.book.binding ?? undefined}
            first={item.first}
            last={item.last}
            onOpen={openBook}
          />
        );
      case 'all':
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowAll(true)}
            style={({ pressed }) => [styles.all, pressed && styles.pressed]}
          >
            <Text style={styles.allText}>{`Show all ${mine.length}`}</Text>
          </Pressable>
        );
      case 'hit': {
        const copy = copyOf(item.hit);
        const key = hitKey(item.hit);
        return (
          <BookRow
            id={copy ? copy.id : key}
            title={item.hit.title}
            author={item.hit.author}
            line={hitLine(item.hit)}
            mine={copy !== null}
            from={item.from}
            // Undefined until its cover has come or there is none.
            image={covers[key]}
            first={item.first}
            last={item.last}
            onOpen={copy ? openBook : openHit}
          />
        );
      }
    }
  }

  return (
    <View style={styles.page}>
      <SearchField
        value={query}
        onChange={text => {
          setQuery(text);
          setShowAll(false);
        }}
        onClear={clear}
        onSearch={search}
        autoFocus={!route.params?.query}
      />
      <FlatList
        {...mist}
        testID="search-list"
        data={items}
        keyExtractor={item => item.key}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
        onEndReachedThreshold={NEAR_END}
        onEndReached={() => {
          useBookSearch
            .getState()
            .more()
            .catch(failure => console.warn('[search]', failure));
        }}
        renderItem={({ item }) => renderItem(item)}
        ListFooterComponent={
          <>
            {loading && <LoadingRows first={hits.length === 0} />}
            {waits && (
              <View style={styles.more}>
                <Button
                  title="Show more"
                  variant="plain"
                  onPress={() => {
                    useBookSearch
                      .getState()
                      .showMore()
                      .catch(failure => console.warn('[search]', failure));
                  }}
                />
              </View>
            )}
            {cut && (
              <Text style={styles.quiet}>
                These are the first {hits.length}. Try a more exact title.
              </Text>
            )}
            {none && elsewhere === 'loading' && (
              <>
                <Say
                  title="No books found"
                  text="Stoddle is asking other libraries now."
                />
                <LoadingRows first />
              </>
            )}
            {others.some(hit => covers[hitKey(hit)] === null) && (
              <Text style={styles.quiet}>
                No cover? Photograph the front, and it becomes the book's cover.
              </Text>
            )}
            {done &&
              hits.length > 0 &&
              told &&
              !never &&
              elsewhere !== 'done' && (
                <View style={styles.more}>
                  <Text style={styles.quiet}>
                    {elsewhere === 'failed'
                      ? "The other libraries didn't answer."
                      : 'Not the one you meant?'}
                  </Text>
                  <Button
                    title={
                      elsewhere === 'failed'
                        ? 'Try again'
                        : 'Look in other libraries'
                    }
                    variant="plain"
                    busy={elsewhere === 'loading'}
                    onPress={() => {
                      useBookSearch
                        .getState()
                        .lookElsewhere()
                        .catch(failure => console.warn('[search]', failure));
                    }}
                  />
                </View>
              )}
            {elsewhere === 'done' && others.length === 0 && hits.length > 0 && (
              <Text style={styles.quiet}>
                The other libraries have nothing more.
              </Text>
            )}
            {error && <Failed error={error} kept={hits.length > 0} />}
            {offline && (
              <Say title="You're offline" text={offlineText('later')}>
                <Button title="Try again" onPress={search} />
                {fillIn}
              </Say>
            )}
            {nothing && (
              <Say
                title="No books found"
                text="Check the spelling, or try only the author or a few words of the title."
              >
                {fillIn}
              </Say>
            )}
            {never ? (
              <Say
                title="Internet lookups are off"
                text="Only your shelf is searched. Turn lookups on in Settings to find other books."
              >
                <Button
                  title="Open Settings"
                  variant="plain"
                  onPress={() => goTo('Me', 'Privacy')}
                />
                {fillIn}
              </Say>
            ) : (
              asked === null &&
              query.trim() === '' &&
              !offline && (
                <Say
                  title="Find any book"
                  text="Type a title, an author or an ISBN. Your shelf shows as you type. Tap Search to look online."
                />
              )
            )}
          </>
        }
      />
    </View>
  );
}

function SearchField({
  value,
  onChange,
  onClear,
  onSearch,
  autoFocus,
}: {
  value: string;
  onChange: (text: string) => void;
  onClear: () => void;
  onSearch: () => void;
  autoFocus: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.bar}>
      <View style={styles.field}>
        <SearchIcon color={colors.faded} size={sizes.searchIcon} />
        <TextInput
          accessibilityLabel="Title, author or ISBN"
          placeholder="Title, author or ISBN"
          placeholderTextColor={colors.faint}
          selectionColor={colors.buckram}
          value={value}
          onChangeText={onChange}
          autoFocus={autoFocus}
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={onSearch}
          style={styles.input}
        />
        {value !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={12}
            onPress={onClear}
          >
            <Text style={styles.clear}>×</Text>
          </Pressable>
        )}
      </View>
      <Button title="Search" onPress={onSearch} />
    </View>
  );
}

const BookRow = memo(function BookRowInner({
  id,
  title,
  author,
  line,
  mine = false,
  from = null,
  image,
  binding,
  first,
  last,
  onOpen,
}: {
  /** What `onOpen` gets: your book's id, or the result's key. */
  id: string;
  title: string;
  author: string;
  line: string;
  /** A result you have. */
  mine?: boolean;
  /** The other library it came from. */
  from?: string | null;
  /** Undefined while it is on its way, null for none. */
  image: string | null | undefined;
  binding?: NonNullable<LibraryBook['binding']>;
  first: boolean;
  last: boolean;
  onOpen: (id: string) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const have = mine ? 'On your shelf' : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, author, line, from, have]
        .filter(Boolean)
        .join(', ')}
      onPress={() => onOpen(id)}
      {...(mine ? holdBook(id) : {})}
      style={({ pressed }) => [
        styles.row,
        first ? styles.first : styles.ruled,
        last && styles.last,
        pressed && styles.pressed,
      ]}
    >
      <BookCover
        size="list"
        binding={image === undefined ? null : binding ?? bindingForTitle(title)}
        image={image ?? undefined}
      />
      <View style={styles.names}>
        <Text style={styles.title} numberOfLines={3}>
          {title}
        </Text>
        {author !== '' && (
          <Text style={styles.author} numberOfLines={2}>
            {author}
          </Text>
        )}
        {line !== '' && <Text style={styles.line}>{line}</Text>}
        {from && <Text style={styles.have}>{from}</Text>}
        {have && <Text style={styles.have}>{have}</Text>}
      </View>
      <ChevronRightIcon color={colors.faint} size={18} />
    </Pressable>
  );
});

/** The next five, on their way. */
function LoadingRows({ first }: { first: boolean }) {
  const styles = useStyles();
  return (
    <View
      accessible
      accessibilityLabel="Finding books"
      accessibilityLiveRegion="polite"
    >
      {[0, 1, 2, 3, 4].map(i => (
        <View
          key={i}
          style={[
            styles.row,
            first && i === 0 ? styles.first : styles.ruled,
            i === 4 && styles.last,
          ]}
        >
          <Skeleton {...coverSizes.list} />
          <View style={[styles.names, styles.lines]}>
            <SkeletonLine width="72%" />
            <SkeletonLine width="46%" />
            <SkeletonLine width="34%" />
          </View>
        </View>
      ))}
    </View>
  );
}

function Failed({
  error,
  kept,
}: {
  error: NonNullable<ReturnType<typeof useBookSearch.getState>['error']>;
  kept: boolean;
}) {
  const connection = useSyncHealth(state => state.connection);
  const { text, settings } = lookupErrorText(
    error.kind,
    'later',
    connection,
    Platform.OS,
    error.busy,
  );
  return (
    <Say
      title={kept ? "The next books didn't come" : "The search didn't finish"}
      text={kept ? `${text} The books above are still here.` : text}
    >
      <Button
        title="Try again"
        onPress={() => {
          useBookSearch
            .getState()
            .retry()
            .catch(failure => console.warn('[search]', failure));
        }}
      />
      {settings && (
        <Button
          title="Open Settings"
          variant="plain"
          onPress={() => {
            Linking.openSettings().catch(() => {});
          }}
        />
      )}
    </Say>
  );
}

function Say({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.say} accessibilityLiveRegion="polite">
      <Text style={styles.sayTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.sayText}>{text}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  // Wraps at the largest text sizes, so the button drops under the field.
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.row,
  },
  field: {
    flexGrow: 1,
    flexBasis: 200,
    minHeight: sizes.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  input: { ...type.body, flex: 1, color: colors.ink, paddingVertical: 10 },
  clear: { ...type.title3, color: colors.faded },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  spaced: { paddingTop: spacing.lg },
  header: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
    backgroundColor: colors.leaf,
  },
  first: {
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
  },
  last: {
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: radius.md,
  },
  ruled: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.rule,
  },
  pressed: { backgroundColor: colors.pressed },
  names: { flex: 1, gap: 3 },
  lines: { gap: 10 },
  title: { ...type.headline, color: colors.ink },
  author: { ...type.subhead, color: colors.faded },
  line: { ...type.footnote, color: colors.faded },
  have: {
    ...type.footnote,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
  more: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  all: {
    minHeight: sizes.row,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.rule,
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  allText: { ...type.body, color: colors.buckram },
  quiet: {
    ...type.footnote,
    color: colors.faded,
    textAlign: 'center',
    padding: spacing.md,
  },
  say: {
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
  },
  sayTitle: { ...type.headline, color: colors.ink, textAlign: 'center' },
  sayText: { ...type.sheetMessage, color: colors.faded, textAlign: 'center' },
}));
