// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your list (1.1, user's design 2026-12-20): each pasted book as Open Library knows it, with a
 * shelf of its own. Books appear as they are found, and their shelves can be chosen meanwhile.
 * Tapping one opens the shelves, Choose another match and Leave it out. One already on the shelf can
 * be joined with that copy, which then has both ISBNs (1.2). Nothing is saved until Add.
 */
import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  booksToAdd,
  copiesToJoin,
  joinState,
  joinsIsbn,
} from '../../domain/pastedList';
import type { JoinState, PastedBook } from '../../domain/pastedList';
import { BOOK_STATUSES } from '../../domain/library';
import type { LibraryBook } from '../../domain/library';
import { isPlaceholderTitle } from '../../domain/importCsv';
import { useLibrary } from '../../stores/library';
import { usePastedList } from '../../stores/pastedList';
import { useSyncHealth } from '../../stores/syncHealth';
import { ActionSheet } from '../../ui/ActionSheet';
import type { SheetAction } from '../../ui/ActionSheet';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import {
  ChevronDownIcon,
  JoinIcon,
  PencilIcon,
  PrintBookIcon,
} from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import { ProgressBar } from '../../ui/ProgressBar';
import {
  coverSizes,
  makeStyles,
  opacity,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import {
  lookupFailureText,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';
import { bookTop, imageTop } from '../menuTop';
import { openShelf } from '../navigationRef';
import { PILE_TITLES } from './piles';
import { resultRow } from './useFindOnline';
import { useImportCovers } from './useImportCovers';

const plural = (count: number) => `${count} ${count === 1 ? 'book' : 'books'}`;

/** `onAdded`: in setup, goes on from there; the covers come with the rest at the end. */
export function PastedBooksScreen({ onAdded }: { onAdded?: () => void } = {}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const { books, covers, finding, stopped, retry, add } = usePastedList();
  const library = useLibrary(state => state.books);
  const libraryCovers = useLibrary(state => state.covers);
  const offline = useSyncHealth(state => state.connection === 'offline');
  const { choice } = useLookupConsent();
  const startCovers = useImportCovers();
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [matching, setMatching] = useState<PastedBook | null>(null);
  const [wantsMatch, setWantsMatch] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<{ added: number; joined: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  // Leaving stops the lookups still to come.
  useEffect(() => () => usePastedList.getState().leave(), []);
  const [why, setWhy] = useState<string | null>(null);
  useEffect(() => {
    setWhy(stopped ? lookupFailureText(stopped, 'later') : null);
  }, [stopped]);

  const waiting = books.filter(book => book.state === 'waiting').length;
  const typed = books.some(
    book => book.state === 'typed' && !book.matches.length,
  );
  const toAdd = booksToAdd(books).length;
  const toJoin = copiesToJoin(books).length;
  const opened = books.find(book => book.key === openKey) ?? null;
  const note =
    why ??
    (typed && !finding
      ? choice === 'never'
        ? "Internet lookups are off in Settings, so your books weren't looked up."
        : offline
        ? offlineText('later')
        : "Books that weren't looked up stay as you typed them."
      : null);

  async function save() {
    setAdding(true);
    setError(null);
    try {
      setAdded(await add());
      haptics.saved();
    } catch {
      setError("That didn't work. Nothing was added, so you can try again.");
      return;
    } finally {
      setAdding(false);
    }
    if (onAdded) {
      onAdded();
      return;
    }
    // Asked once, for the whole list: what is still missing is only covers.
    startCovers({ details: false }).catch(failure =>
      console.warn('[paste]', failure),
    );
  }

  /** One already on the shelf has no shelf to choose: only which book it is. */
  const open = useCallback((key: number) => {
    const book = usePastedList.getState().books.find(b => b.key === key);
    if (book?.state !== 'here') setOpenKey(key);
    else {
      setWantsMatch(false);
      setMatching(book);
    }
  }, []);

  const mist = useMistScroll();
  if (added !== null)
    return (
      <View style={[styles.page, styles.done]}>
        <Text style={styles.title} accessibilityRole="header">
          {tally('Added', 'Joined', added.added, added.joined)}
        </Text>
        {onAdded ? (
          <Button title="Next" onPress={onAdded} />
        ) : (
          <Button title="Go to Shelf" onPress={openShelf} />
        )}
      </View>
    );

  const matchingHere = matching?.hereId
    ? library.find(b => b.id === matching.hereId)
    : undefined;
  // An ISBN pasted on its own is said as one.
  const asTyped = !matching
    ? ''
    : isPlaceholderTitle(matching.typed.title)
    ? matching.typed.title
    : `“${matching.typed.title}”`;

  const head = finding
    ? `Finding your books… ${books.length - waiting} of ${books.length}`
    : `${plural(books.length)} in your list`;
  return (
    <View style={styles.page}>
      <FlatList
        {...mist}
        data={books}
        keyExtractor={book => String(book.key)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
        ListHeaderComponent={
          <View style={styles.head}>
            <Text style={finding ? styles.finding : styles.quiet}>{head}</Text>
            {finding && (
              <ProgressBar
                thin
                value={(books.length - waiting) / Math.max(1, books.length)}
                label="Books found"
              />
            )}
          </View>
        }
        renderItem={({ item, index }) => (
          <BookRow
            book={item}
            image={item.hereId ? libraryCovers[item.hereId] : covers[item.key]}
            {...shelfOf(item, library)}
            first={index === 0}
            last={index === books.length - 1}
            onOpen={open}
          />
        )}
        ListFooterComponent={
          <View style={styles.foot}>
            <Text style={styles.quiet}>
              {finding
                ? 'You can choose shelves while the rest are found.'
                : 'Tap a book to change its shelf, pick another match or leave it out.'}
            </Text>
            {note && <Text style={styles.quiet}>{note}</Text>}
            {error && <Text style={[styles.quiet, styles.error]}>{error}</Text>}
            {stopped && !finding && (
              <Button
                title="Try again"
                variant="plain"
                onPress={() =>
                  retry().catch(failure => console.warn('[paste]', failure))
                }
              />
            )}
            {!finding &&
              (toAdd + toJoin > 0 ? (
                <Button
                  title={tally('Add', 'Join', toAdd, toJoin)}
                  busy={adding}
                  onPress={save}
                />
              ) : (
                <Text style={styles.quiet}>
                  {books.some(book => book.out)
                    ? 'No books left to add.'
                    : 'Every book in your list is already on your shelf.'}
                </Text>
              ))}
          </View>
        }
      />
      <ShelfSheet
        book={opened}
        onClose={() => setOpenKey(null)}
        onMatch={() => {
          // The choices open once this sheet has gone: iOS shows one at a time.
          setMatching(opened);
          setWantsMatch(true);
          setOpenKey(null);
        }}
        onClosed={() => setWantsMatch(false)}
      />
      <ActionSheet
        visible={matching !== null && !wantsMatch}
        title="Choose another match"
        top={
          !matching
            ? undefined
            : matchingHere
            ? {
                ...bookTop(matchingHere),
                line: matching.joins ? 'Joined with your copy' : asTyped,
              }
            : imageTop(covers[matching.key], asTyped)
        }
        actions={
          matching
            ? [
                ...matching.matches.map(match => ({
                  ...resultRow(match),
                  Icon: PrintBookIcon,
                  chosen: !matching.joins && matching.match === match,
                  onPress: () =>
                    usePastedList.getState().choose(matching.key, match),
                })),
                ...joinRow(matching, matchingHere),
                {
                  title: 'Keep it as I typed it',
                  Icon: PencilIcon,
                  startsGroup: true,
                  chosen: !matching.joins && matching.match === null,
                  onPress: () =>
                    usePastedList.getState().choose(matching.key, null),
                },
              ]
            : []
        }
        onClose={() => setMatching(null)}
      />
    </View>
  );
}

/** "Add 2 books, join 1", or the one of the two there is. */
const tally = (add: string, join: string, adds: number, joins: number) =>
  joins === 0
    ? `${add} ${plural(adds)}`
    : adds === 0
    ? `${join} ${plural(joins)}`
    : `${add} ${plural(adds)}, ${join.toLowerCase()} ${joins}`;

/** The shelf a pasted book is already on, and whether it is joined with that copy. */
function shelfOf(book: PastedBook, library: readonly LibraryBook[]) {
  const here = library.find(b => b.id === book.hereId);
  return { here: here?.status, join: joinState(book, here) };
}

/** Join with the copy on the shelf (1.2), or take that back until the list is added. */
function joinRow(
  book: PastedBook,
  here: LibraryBook | undefined,
): SheetAction[] {
  const state = joinState(book, here);
  if (!here || (state !== 'offered' && state !== 'chosen')) return [];
  const joins = state === 'chosen';
  return [
    {
      title: joins ? 'Joined with my copy' : 'Join with my copy',
      detail: joins
        ? `One book${
            joinsIsbn(book, here) ? ', with both ISBNs' : ''
          }. Tap to undo.`
        : [
            `On ${PILE_TITLES[here.status]}`,
            here.totalPages > 0 ? `${here.totalPages} pages` : null,
          ]
            .filter(Boolean)
            .join(' · '),
      Icon: JoinIcon,
      startsGroup: true,
      chosen: joins,
      onPress: () => usePastedList.getState().setJoins(book.key, !joins),
    },
  ];
}

/** What the book is called: its match, else as typed. */
const namesOf = (book: PastedBook) => ({
  title: book.match?.title ?? book.typed.title,
  author: book.match?.author || book.typed.author,
});

const BookRow = memo(function BookRowInner({
  book,
  image,
  here,
  join,
  first,
  last,
  onOpen,
}: {
  book: PastedBook;
  image?: string;
  /** The shelf it is already on. */
  here?: PastedBook['status'];
  join: JoinState;
  first: boolean;
  last: boolean;
  onOpen: (key: number) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { title, author } = namesOf(book);
  const shelf = PILE_TITLES[book.status];
  const joined = join === 'chosen' || join === 'before';
  const line = book.out
    ? 'Left out'
    : book.state === 'waiting'
    ? 'Looking it up…'
    : joined
    ? `Joined with your copy${here ? `, on ${PILE_TITLES[here]}` : ''}`
    : book.state === 'here'
    ? here
      ? `Already on your shelf, under ${PILE_TITLES[here]}`
      : 'Already on your shelf'
    : book.state === 'notFound'
    ? "Not found. It's added as you typed it."
    : null;
  const isHere = book.state === 'here';
  // Nothing to change on one that is here, unless it can be joined or is another book.
  const tappable =
    !isHere ||
    join === 'offered' ||
    join === 'chosen' ||
    book.matches.length > 1;
  return (
    <Pressable
      disabled={!tappable}
      accessibilityRole={tappable ? 'button' : 'text'}
      accessibilityLabel={[title, author, line, !isHere && !book.out && shelf]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={
        !tappable
          ? undefined
          : isHere
          ? 'Opens its matches'
          : 'Changes its shelf'
      }
      onPress={() => onOpen(book.key)}
      style={({ pressed }) => [
        styles.row,
        first ? styles.first : styles.ruled,
        last && styles.last,
        pressed && styles.pressed,
      ]}
    >
      <ListCover book={book} image={image} />
      <View style={[styles.names, book.out && styles.out]}>
        <View>
          <Text style={styles.name}>{title}</Text>
          {author !== '' && <Text style={styles.line}>{author}</Text>}
        </View>
        {line && joined ? (
          <View style={styles.joined}>
            <JoinIcon color={colors.buckram} size={16} />
            <Text style={styles.joinedText}>{line}</Text>
          </View>
        ) : line ? (
          <Text style={styles.line}>{line}</Text>
        ) : null}
        {!isHere && !book.out && <ShelfPill shelf={shelf} />}
      </View>
    </Pressable>
  );
});

function ShelfPill({ shelf }: { shelf: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{shelf}</Text>
      <ChevronDownIcon color={colors.buckram} size={14} />
    </View>
  );
}

/** Its cover, a blank while one may still come, or a question mark for a book not found. */
function ListCover({ book, image }: { book: PastedBook; image?: string }) {
  const styles = useStyles();
  if (image)
    return (
      <Image
        source={{ uri: image }}
        style={[styles.cover, book.out && styles.out]}
        fadeDuration={0}
      />
    );
  if (book.state === 'notFound' || book.state === 'typed')
    return (
      <View style={[styles.cover, styles.unknown]}>
        <Text style={styles.mark}>?</Text>
      </View>
    );
  return <View style={[styles.cover, styles.blank]} />;
}

function ShelfSheet({
  book,
  onClose,
  onMatch,
  onClosed,
}: {
  book: PastedBook | null;
  onClose: () => void;
  onMatch: () => void;
  onClosed: () => void;
}) {
  const [last, setLast] = useState(book);
  if (book && book !== last) setLast(book);
  if (!last) return null;
  const { setStatus, setOut } = usePastedList.getState();
  const { title, author } = namesOf(last);
  // With a placeholder for a title, the ISBN says which book it is.
  const heading =
    isPlaceholderTitle(title) || author === '' ? title : `${title} · ${author}`;
  return (
    <GrowSheet
      visible={book !== null}
      from={null}
      title={heading}
      onClose={onClose}
      onClosed={onClosed}
    >
      <Group header="Put it on">
        {BOOK_STATUSES.map(status => (
          <Row
            key={status}
            title={PILE_TITLES[status]}
            selected={!last.out && last.status === status}
            onPress={() => {
              haptics.tick();
              setStatus(last.key, status);
              setOut(last.key, false);
              onClose();
            }}
          />
        ))}
      </Group>
      <Group>
        {last.matches.length > 0 && (
          <Row title="Choose another match" onPress={onMatch} />
        )}
        {!last.out && (
          <Row
            title="Leave it out"
            onPress={() => {
              setOut(last.key, true);
              onClose();
            }}
          />
        )}
      </Group>
    </GrowSheet>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  done: { padding: spacing.md, gap: spacing.lg, justifyContent: 'center' },
  title: { ...type.headline2, color: colors.ink, textAlign: 'center' },
  content: { padding: spacing.md },
  head: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  foot: { gap: spacing.md, paddingTop: spacing.sm },
  finding: { ...type.subhead, color: colors.ink },
  quiet: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  error: { color: colors.danger },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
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
  names: { flex: 1, gap: spacing.sm },
  out: { opacity: opacity.disabled },
  name: { ...type.headline, color: colors.ink },
  line: { ...type.footnote, color: colors.faded },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  joinedText: { ...type.footnote, color: colors.buckram, flexShrink: 1 },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: sizes.buttonCompact,
    paddingHorizontal: 14,
    paddingVertical: spacing.xs,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckramSoft,
  },
  pillText: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
  },
  cover: {
    ...coverSizes.list,
    borderTopLeftRadius: radius.spine,
    borderBottomLeftRadius: radius.spine,
    borderTopRightRadius: radius.fore,
    borderBottomRightRadius: radius.fore,
  },
  blank: { backgroundColor: colors.rule },
  unknown: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    borderRadius: radius.fore,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { ...type.title2, color: colors.faded },
}));
