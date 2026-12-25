// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Paste a list (1.1; one page since 1.2, user-approved pictures 2026-12-26). The reader types a
 * title and goes to the next line, and it is looked up while they type on; a pasted list becomes one
 * line a book. Each match is ticked or crossed, and a cross shows the next one. Typing an author is
 * the last resort. Tapping an answered book opens the shelves, Choose another match and Leave it
 * out. Nothing is saved until Add.
 *
 * The list scrolls inside its card, and the line being typed is under it, not in it: however long
 * the list is, that line stays over the keyboard.
 */
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  useKeyboardState,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Animated, {
  interpolateColor,
  SlideInRight,
  SlideOutLeft,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bookLookup } from '../../data/bookLookup';
import {
  asksFor,
  booksToAdd,
  copiesToJoin,
  isOpen,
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
import { dialBottom, useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { GrowSheet } from '../../ui/GrowSheet';
import { haptics } from '../../ui/haptics';
import {
  CheckIcon,
  CrossIcon,
  JoinIcon,
  PencilIcon,
  PrintBookIcon,
} from '../../ui/icons';
import { useMistScroll } from '../../ui/mistScroll';
import { duration, ease } from '../../ui/motion';
import {
  makeStyles,
  opacity,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import {
  confirmLookup,
  lookupFailureText,
  offlineText,
  PASTED_CONSENT,
  useLookupConsent,
} from '../lookupConsent';
import { bookTop, imageTop } from '../menuTop';
import { openShelf } from '../navigationRef';
import { PILE_TITLES } from './piles';
import { resultRow } from './useFindOnline';
import { useImportCovers } from './useImportCovers';

const plural = (count: number) => `${count} ${count === 1 ? 'book' : 'books'}`;
const warn = (error: unknown) => console.warn('[paste]', error);

const ERRORS = {
  EMPTY: null,
  TWICE: "That one's in your list already.",
  STODDLE_EXPORT:
    'This is a Stoddle export. Save it as a file, then use Choose files.',
} as const;

/** The app's own page: the bar over it has the title. */
export function PasteListScreen() {
  return <PasteList />;
}

/** `onAdded`: in setup, goes on from there; the covers come with the rest at the end. */
export function PasteList({ onAdded }: { onAdded?: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { books, covers, agreed, stopped, finding } = usePastedList();
  const library = useLibrary(state => state.books);
  const libraryCovers = useLibrary(state => state.covers);
  const offline = useSyncHealth(state => state.connection === 'offline');
  const consent = useLookupConsent();
  const startCovers = useImportCovers();
  const [text, setText] = useState('');
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [matching, setMatching] = useState<PastedBook | null>(null);
  const [wantsMatch, setWantsMatch] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<{ added: number; joined: number } | null>(
    null,
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const list = useRef<ComponentRef<typeof FlatList<PastedBook>>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  /** The question is open: what is entered meanwhile waits for the same answer. */
  const asking = useRef(false);
  /** The list goes to its end once the books just entered have been drawn. */
  const toEnd = useRef(false);
  /** What is typed into: the next title, or the author of the book with this key. */
  const typingIn = useRef<'title' | number | null>(null);

  const keyboardUp = useKeyboardState(keyboard => keyboard.isVisible);
  const keyboard = useReanimatedKeyboardAnimation();
  const rest = onAdded ? dialBottom(insets.bottom) + spacing.xl : dialPad;
  // The page ends at the keyboard's top, or clear of the dial.
  const room = useAnimatedStyle(() => ({
    height: Math.max(rest, -keyboard.height.value),
  }));

  /** Looks up what waits, once the reader has agreed; without that, the books stay as typed. */
  const lookUp = useCallback(async () => {
    const store = usePastedList.getState();
    if (asking.current || !store.books.some(b => b.state === 'waiting')) return;
    asking.current = true;
    try {
      // Checking sends nothing.
      const online =
        consent.choice !== 'never' &&
        store.agreed !== false &&
        (await bookLookup()
          .online()
          .catch(() => false));
      if (online && usePastedList.getState().agreed === null)
        store.agree(await confirmLookup(consent, PASTED_CONSENT));
      if (online && usePastedList.getState().agreed) store.find().catch(warn);
      else store.skip();
    } finally {
      asking.current = false;
    }
  }, [consent]);

  // A list left before is still here, and goes on. Leaving stops the lookups still to come.
  const resume = useRef(lookUp);
  useEffect(() => {
    resume.current().catch(warn);
    return () => usePastedList.getState().leave();
  }, []);
  useEffect(() => {
    setWhy(stopped ? lookupFailureText(stopped, 'later') : null);
  }, [stopped]);

  /** Puts what was typed or pasted in the list. An empty line puts the keyboard away. */
  function enter(typed: string) {
    if (typed.trim() === '') {
      setText('');
      input.current?.blur();
      return;
    }
    const error = usePastedList.getState().enter(typed);
    setProblem(error && ERRORS[error]);
    setText('');
    if (error) return;
    haptics.tick();
    toEnd.current = true;
    lookUp().catch(warn);
  }

  const answer = useCallback((key: number, right: boolean) => {
    if (right) haptics.choose();
    else haptics.tick();
    setProblem(null);
    usePastedList.getState().answer(key, right);
  }, []);

  const tell = useCallback(
    (key: number, words: string) => {
      if (words.trim() === '') return;
      usePastedList.getState().tell(key, words);
      lookUp().catch(warn);
    },
    [lookUp],
  );

  /** One already on the shelf has no shelf to choose: only which book it is. */
  const open = useCallback((key: number) => {
    const book = usePastedList.getState().books.find(b => b.key === key);
    if (book?.state !== 'here') setOpenKey(key);
    else {
      setWantsMatch(false);
      setMatching(book);
    }
  }, []);

  /** Brings a book into view, whole. */
  const show = useCallback((key: number, animated: boolean) => {
    const index = usePastedList.getState().books.findIndex(b => b.key === key);
    if (index >= 0)
      list.current?.scrollToIndex({ index, viewPosition: 0.5, animated });
  }, []);

  /** The keyboard came or went: what is being typed about stays in view. */
  function keepInView() {
    if (typingIn.current === 'title')
      list.current?.scrollToEnd({ animated: false });
    else if (typingIn.current !== null) show(typingIn.current, false);
  }

  const typeIn = useCallback(
    (key: number | null) => {
      typingIn.current = key;
      if (key !== null) show(key, true);
    },
    [show],
  );
  const nextTitle = useCallback(() => input.current?.focus(), []);

  async function save() {
    // A title still on the line is one of the books.
    if (text.trim() !== '') {
      enter(text);
      return;
    }
    const first = books.find(isOpen);
    if (first) {
      show(first.key, !reduceMotion);
      setProblem(
        first.state === 'waiting'
          ? 'Still looking for this one.'
          : 'Is this the right book? Tap the tick or the cross.',
      );
      return;
    }
    setAdding(true);
    setProblem(null);
    try {
      setAdded(await usePastedList.getState().add());
      haptics.saved();
    } catch {
      setProblem("That didn't work. Nothing was added, so you can try again.");
      return;
    } finally {
      setAdding(false);
    }
    if (onAdded) {
      onAdded();
      return;
    }
    // Asked once, for the whole list: what is still missing is only covers.
    startCovers({ details: false }).catch(warn);
  }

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

  const opened = books.find(book => book.key === openKey) ?? null;
  const toAdd = booksToAdd(books).length;
  const toJoin = copiesToJoin(books).length;
  const unanswered = books.some(isOpen);
  const unasked = books.some(book => book.state === 'typed' && book.unasked);
  const note =
    why ??
    (unasked && !finding
      ? consent.choice === 'never'
        ? "Internet lookups are off in Settings, so your books weren't looked up."
        : offline
        ? offlineText('later')
        : "Books that weren't looked up stay as you typed them."
      : null);
  const matchingHere = matching?.hereId
    ? library.find(b => b.id === matching.hereId)
    : undefined;
  // An ISBN pasted on its own is said as one.
  const asTyped = !matching
    ? ''
    : isPlaceholderTitle(matching.typed.title)
    ? matching.typed.title
    : `“${matching.typed.title}”`;

  return (
    <View style={styles.page}>
      {onAdded ? (
        <Text
          style={styles.heading}
          accessibilityRole="header"
          maxFontSizeMultiplier={1.4}
        >
          Which books?
        </Text>
      ) : null}
      <View style={styles.card}>
        <FlatList
          {...mist}
          ref={list}
          testID="pasted-list"
          style={styles.list}
          data={books}
          keyExtractor={book => String(book.key)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          alwaysBounceVertical={false}
          onContentSizeChange={() => {
            if (!toEnd.current) return;
            toEnd.current = false;
            list.current?.scrollToEnd({ animated: !reduceMotion });
          }}
          onLayout={keepInView}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            // Not drawn yet: near it first, then to it.
            list.current?.scrollToOffset({
              offset: index * averageItemLength,
              animated: false,
            });
            setTimeout(
              () =>
                list.current?.scrollToIndex({
                  index,
                  viewPosition: 0.5,
                  animated: false,
                }),
              50,
            );
          }}
          renderItem={({ item }) => (
            <BookRow
              book={item}
              image={
                item.hereId ? libraryCovers[item.hereId] : covers[item.key]
              }
              {...shelfOf(item, library)}
              still={reduceMotion}
              onOpen={open}
              onAnswer={answer}
              onTell={tell}
              onTypeIn={typeIn}
              onTold={nextTitle}
            />
          )}
        />
        <TextInput
          ref={input}
          style={styles.input}
          value={text}
          onChangeText={value => {
            // A pasted list, or a keyboard that puts the line end in the text.
            if (/[\r\n]/.test(value)) enter(value);
            else {
              setText(value);
              setProblem(null);
            }
          }}
          onSubmitEditing={event => enter(event.nativeEvent.text)}
          onFocus={() => {
            typingIn.current = 'title';
            list.current?.scrollToEnd({ animated: false });
          }}
          onBlur={() => {
            if (typingIn.current === 'title') typingIn.current = null;
          }}
          // On one line only, a phone joins the lines of a pasted list.
          multiline
          submitBehavior="submit"
          returnKeyType="next"
          autoFocus={books.length === 0}
          autoCorrect={false}
          autoCapitalize="sentences"
          selectionColor={colors.buckram}
          accessibilityLabel="Title or ISBN"
          accessibilityHint="Return adds it to the list"
          placeholder={books.length === 0 ? 'Title' : 'Next title'}
          placeholderTextColor={colors.faded}
          maxFontSizeMultiplier={1.6}
        />
      </View>
      <View style={styles.foot}>
        {problem ?? note ? (
          <Text
            style={[styles.note, problem !== null && styles.error]}
            accessibilityLiveRegion="polite"
          >
            {problem ?? note}
          </Text>
        ) : null}
        {keyboardUp || books.length === 0 ? null : (
          <>
            {unasked && !finding && consent.choice !== 'never' ? (
              <Button
                title="Look them up"
                variant="plain"
                onPress={() => {
                  // Asked again only if the answer was no.
                  if (agreed === false)
                    usePastedList.setState({ agreed: null });
                  usePastedList.getState().unskip();
                  lookUp().catch(warn);
                }}
              />
            ) : null}
            {toAdd + toJoin > 0 || unanswered ? (
              <Button
                title={
                  toAdd + toJoin > 0
                    ? tally('Add', 'Join', toAdd, toJoin)
                    : 'Add'
                }
                busy={adding}
                onPress={save}
              />
            ) : (
              <Text style={styles.note}>
                {books.some(book => book.out)
                  ? 'No books left to add.'
                  : 'Every book in your list is already on your shelf.'}
              </Text>
            )}
          </>
        )}
      </View>
      <Animated.View style={room} />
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
  still,
  onOpen,
  onAnswer,
  onTell,
  onTypeIn,
  onTold,
}: {
  book: PastedBook;
  image?: string;
  /** The shelf it is already on. */
  here?: PastedBook['status'];
  join: JoinState;
  /** Reduce Motion. */
  still: boolean;
  onOpen: (key: number) => void;
  onAnswer: (key: number, right: boolean) => void;
  onTell: (key: number, words: string) => void;
  /** Its author is being typed, or no longer is. */
  onTypeIn: (key: number | null) => void;
  /** The author was given: on to the next title. */
  onTold: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { title, author } = namesOf(book);
  const isHere = book.state === 'here';
  const asked = book.state === 'found' && !book.right && !book.out;
  const small = !asked && book.state !== 'waiting';
  const asks = asksFor(book);
  const joined = join === 'chosen' || join === 'before';
  const shelf = PILE_TITLES[book.status];
  // From a book to tick to one ticked: the cross goes, and the row draws in.
  const settled = useSharedValue(small ? 1 : 0);
  useEffect(() => {
    settled.value = still
      ? Number(small)
      : withTiming(Number(small), {
          duration: duration.standard,
          easing: ease.out,
        });
  }, [settled, small, still]);
  const coverSize = useAnimatedStyle(() => ({
    width: ASKED.width + (ANSWERED.width - ASKED.width) * settled.value,
    height: ASKED.height + (ANSWERED.height - ASKED.height) * settled.value,
  }));
  const crossed = useAnimatedStyle(() => ({
    width: ROUND * (1 - settled.value),
    marginRight: spacing.sm * (1 - settled.value),
    transform: [{ scale: 1 - settled.value }],
  }));
  const ticked = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      settled.value,
      [0, 1],
      [colors.buckram, colors.leaf],
    ),
  }));

  const line = book.out
    ? 'Left out'
    : book.state === 'waiting'
    ? 'Looking…'
    : joined
    ? `Joined with your copy${here ? `, on ${PILE_TITLES[here]}` : ''}`
    : isHere
    ? here
      ? `Already on your shelf, under ${PILE_TITLES[here]}`
      : 'Already on your shelf'
    : asked
    ? null
    : asks === 'title'
    ? "Open Library doesn't know this one. What's its title?"
    : asks === 'author' && book.state === 'notFound'
    ? book.wrong?.length
      ? 'None of those? Add the author.'
      : 'Not found. Add the author.'
    : shelf;
  // Nothing to change on one that is here, unless it can be joined or is another book.
  const tappable =
    !asked &&
    book.state !== 'waiting' &&
    (!isHere ||
      join === 'offered' ||
      join === 'chosen' ||
      book.matches.length > 1);
  const named = [title, author].filter(Boolean).join(', ');
  return (
    <View style={styles.slot}>
      <Animated.View
        // Another match comes in from the right as the crossed one leaves to the left.
        key={book.wrong?.length ?? 0}
        entering={
          still || !book.wrong?.length
            ? undefined
            : SlideInRight.duration(duration.emphasized)
        }
        exiting={still ? undefined : SlideOutLeft.duration(duration.emphasized)}
      >
        <View style={styles.row}>
          <Pressable
            disabled={!tappable}
            accessibilityRole={tappable ? 'button' : 'text'}
            accessibilityLabel={[named, line].filter(Boolean).join(', ')}
            accessibilityHint={
              !tappable
                ? undefined
                : isHere
                ? 'Opens its matches'
                : 'Changes its shelf'
            }
            onPress={() => onOpen(book.key)}
            style={({ pressed }) => [styles.tap, pressed && styles.pressed]}
          >
            <Animated.View style={[styles.cover, coverSize]}>
              <Cover book={book} image={image} />
            </Animated.View>
            <View style={[styles.names, book.out && styles.out]}>
              <Text style={styles.name}>{title}</Text>
              {author !== '' && <Text style={styles.line}>{author}</Text>}
              {line && joined ? (
                <View style={styles.joined}>
                  <JoinIcon color={colors.buckram} size={16} />
                  <Text style={styles.joinedText}>{line}</Text>
                </View>
              ) : line ? (
                <Text style={styles.line}>{line}</Text>
              ) : null}
            </View>
          </Pressable>
          {book.state === 'found' && !book.out ? (
            <>
              <Animated.View style={[styles.cross, crossed]}>
                <Pressable
                  disabled={!asked}
                  accessibilityRole="button"
                  accessibilityLabel={`Wrong: ${named}`}
                  accessibilityElementsHidden={!asked}
                  importantForAccessibility={
                    asked ? 'auto' : 'no-hide-descendants'
                  }
                  onPress={() => onAnswer(book.key, false)}
                  style={[styles.round, styles.roundSoft]}
                >
                  <CrossIcon color={colors.buckram} size={20} />
                </Pressable>
              </Animated.View>
              <Animated.View style={[styles.round, ticked]}>
                <Pressable
                  disabled={!asked}
                  accessibilityRole={asked ? 'button' : 'image'}
                  accessibilityLabel={asked ? `Right: ${named}` : 'Right'}
                  onPress={() => onAnswer(book.key, true)}
                  style={styles.round}
                >
                  <CheckIcon
                    color={asked ? colors.onAccent : colors.buckram}
                    size={20}
                  />
                </Pressable>
              </Animated.View>
            </>
          ) : null}
        </View>
        {asks ? (
          <TextInput
            style={styles.author}
            accessibilityLabel={
              asks === 'title' ? `Title of ${title}` : `Author of ${title}`
            }
            placeholder={asks === 'title' ? 'Title' : 'Author'}
            placeholderTextColor={colors.faded}
            selectionColor={colors.buckram}
            autoCorrect={false}
            autoCapitalize="words"
            returnKeyType="next"
            submitBehavior="submit"
            onFocus={() => onTypeIn(book.key)}
            onBlur={() => onTypeIn(null)}
            onSubmitEditing={onTold}
            // Also when the reader taps elsewhere: what was typed isn't lost.
            onEndEditing={event => onTell(book.key, event.nativeEvent.text)}
            maxFontSizeMultiplier={1.6}
          />
        ) : null}
      </Animated.View>
    </View>
  );
});

/** Its cover, a blank while one may still come, or a question mark for a book kept as typed. */
function Cover({ book, image }: { book: PastedBook; image?: string }) {
  const styles = useStyles();
  if (image)
    return (
      <Image
        source={{ uri: image }}
        style={[styles.whole, book.out && styles.out]}
        fadeDuration={0}
      />
    );
  if (book.state === 'notFound' || book.state === 'typed')
    return (
      <View style={[styles.whole, styles.unknown]}>
        <Text style={styles.mark} maxFontSizeMultiplier={1}>
          ?
        </Text>
      </View>
    );
  return <View style={[styles.whole, styles.blank]} />;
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

/** A cover beside its tick and cross, and once it is answered. */
const ASKED = { width: 50, height: 74 };
const ANSWERED = { width: 30, height: 44 };
/** The round tick and cross. */
const ROUND = 46;
/** Three lines of a long title; longer ones scroll. */
const INPUT_MAX = 110;

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  done: { padding: spacing.md, gap: spacing.lg, justifyContent: 'center' },
  title: { ...type.headline2, color: colors.ink, textAlign: 'center' },
  heading: {
    ...type.ceremony,
    lineHeight: 40,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
  },
  // As tall as its books, until there is no more room: then the list in it scrolls.
  card: {
    flexShrink: 1,
    margin: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
    overflow: 'hidden',
  },
  list: { flexGrow: 0, flexShrink: 1 },
  input: {
    ...type.bodySerif,
    color: colors.ink,
    flexShrink: 0,
    minHeight: sizes.minTap + spacing.sm,
    maxHeight: INPUT_MAX,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.row,
    paddingBottom: spacing.row,
    textAlignVertical: 'center',
  },
  foot: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  note: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  error: { color: colors.danger },
  slot: {
    overflow: 'hidden',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.rule,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.sm,
  },
  tap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingVertical: 10,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
  },
  pressed: { backgroundColor: colors.pressed },
  names: { flex: 1 },
  out: { opacity: opacity.disabled },
  name: { ...type.headline, color: colors.ink },
  line: { ...type.footnote, color: colors.faded },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  joinedText: { ...type.footnote, color: colors.buckram, flexShrink: 1 },
  cross: { overflow: 'hidden' },
  round: {
    width: ROUND,
    height: ROUND,
    borderRadius: ROUND / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundSoft: { backgroundColor: colors.buckramSoft },
  author: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.buckramSoft,
    borderRadius: radius.md,
    minHeight: sizes.minTap,
    paddingHorizontal: spacing.row,
    marginHorizontal: spacing.md,
    marginBottom: spacing.row,
  },
  cover: {
    borderTopLeftRadius: radius.spine,
    borderBottomLeftRadius: radius.spine,
    borderTopRightRadius: radius.fore,
    borderBottomRightRadius: radius.fore,
    overflow: 'hidden',
  },
  whole: { width: '100%', height: '100%' },
  blank: { backgroundColor: colors.rule },
  unknown: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    borderRadius: radius.fore,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { ...type.headline, color: colors.faded },
}));
