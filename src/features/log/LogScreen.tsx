// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Log: your library and your reading. The curved shelf of books you're reading, the chosen book
 * with its timer, stats and history, your reading across every book, and the other piles on
 * shelves of their own: Reading next, Want to read, Finished and Didn't finish, ten of each with See all,
 * and at the very bottom the Lent shelf while a book is lent out (`loans/LentShelf.tsx`).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Animated, {
  FadeIn,
  FadeOut,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { coverColoursLater } from '../../data/coverColours';
import { bindingForTitle } from '../../domain/bindings';
import {
  bookStats,
  finishedInYear,
  pileOf,
  pilePreview,
  readingTotals,
} from '../../domain/library';
import type { Rect } from '../../domain/coverFlight';
import type { LibraryBook } from '../../domain/library';
import { notesLine } from '../../domain/sessionNotes';
import type { Session } from '../../domain/types';
import { lastRead } from '../../domain/lastRead';
import { choosePicks, picksMessage } from '../../domain/picks';
import { PICKS_CATALOG } from '../../domain/picksCatalog';
import { useProfiles } from '../../stores/profiles';
import { localDate } from '../../domain/week';
import { useCircles } from '../../stores/circles';
import { sessionsOf, sweepCovers, useLibrary } from '../../stores/library';
import { useLaunch } from '../../stores/launch';
import { deviceTimeZone } from '../../stores/stats';
import { PaintingBackdrop } from '../../ui/PaintingBackdrop';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { formatDate, formatDateTime } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { LogIcon } from '../../ui/icons';
import { GoalPrompt } from '../GoalPrompt';
import { makeStyles, spacing } from '../../ui/theme';
import { tabGems } from '../tabGems';
import { useTabBadges } from '../useTabBadges';
import { useLookupConsent } from '../lookupConsent';
import { coversAllowed } from '../../domain/look';
import { useDialPageGems, useDialScrollAt } from '../dialPageGems';
import { openLogFor as openLogPage } from './openLog';
import type { LogParams } from './LogNavigator';
import { circlesOfBook, openCircleFrom, readingPainting } from './bookCircles';
import { LentShelf } from '../loans/LentShelf';
import { useMissingCovers } from './useMissingCovers';
import { BookShelf } from './BookShelf';
import { BookTiles } from './BookTiles';
import { LogoEgg } from './LogoEgg';
import { BookStatsGrid, ReadingStatsGrid } from './StatGrids';
import { ShelfBend } from './ShelfBend';
import { useBookActions } from './useBookActions';
import { LOWER_PILES, PILE_TITLES, ratingText } from './piles';
import { useDialInset } from '../../ui/dialInset';
import { MIST_THROTTLE, useMistScrollAt } from '../../ui/mistScroll';
import { useConfirm } from '../../ui/useConfirm';
import { useWalkthroughTarget } from '../walkthrough/targets';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';

const NO_GENRES: readonly string[] = [];

/** How long the circle's painting behind Reading now takes to fade in or out. */
const PAINTING_FADE_MS = 400;

/** How long Log rests on a book before reading its cover's colours, after the shelf settles. */
const WARM_COLOURS_AFTER_MS = 600;

type Props = NativeStackScreenProps<LogParams, 'LogHome'>;

/** "28 minutes, with the timer": one plain line instead of a dotted string. */
function sessionLine(session: Session): string {
  const minutes =
    session.minutes === 1 ? '1 minute' : `${session.minutes} minutes`;
  return session.source === 'timer' ? `${minutes}, with the timer` : minutes;
}

const coverOf = (book: LibraryBook) =>
  book.binding ?? bindingForTitle(book.title);

export function LogScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const insets = useSafeAreaInsets();
  const books = useLibrary(state => state.books);
  const allSessions = useLibrary(state => state.sessions);
  const links = useLibrary(state => state.links);
  const covers = useLibrary(state => state.covers);
  const details = useLibrary(state => state.details);
  const loaded = useLibrary(state => state.loaded);
  const selectedId = useLibrary(state => state.selectedId);
  const { select } = useLibrary.getState();
  const circles = useCircles(state => state.circles);
  const { error, setError, openMenu, startFinish, startStop, sheets } =
    useBookActions({
      onEdit: target => navigation.navigate('EditBook', { id: target.id }),
      onLog: target => openLogPage(target.id),
    });
  const [editingGoal, setEditingGoal] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // Past the top, a paper fade keeps text from showing under the status bar.
  const [scrolled, setScrolled] = useState(false);
  /** Reading now's height with View more closed: the painting keeps it when View more opens. */
  const [closedHeight, setClosedHeight] = useState(0);
  const reduceMotion = useReducedMotion();
  const reads = useLibrary(state => state.reads);
  const goal = useLibrary(state => state.goal);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  /** How present Reading now's middle book is: its heading and the glow fade with it. */
  const shelfFocus = useSharedValue(1);

  const book = books.find(b => b.id === selectedId) ?? null;
  /** Set once Log has drawn a book, so a painting there from the start doesn't fade in at launch. */
  const paintingSeen = useRef(false);
  const hasBook = book !== null;
  useEffect(() => {
    if (hasBook) paintingSeen.current = true;
  });
  // Read the middle book's cover colours while Log rests, so its book view opens with them.
  const selectedCover = selectedId ? covers[selectedId] : undefined;
  useEffect(() => {
    if (!selectedCover) return;
    const idle = setTimeout(() => {
      coverColoursLater(selectedCover).catch(() => {});
    }, WARM_COLOURS_AFTER_MS);
    return () => clearTimeout(idle);
  }, [selectedCover]);
  const reading = useMemo(() => pileOf(books, 'reading'), [books]);
  const readingCount = reading.length;
  const markCoversReady = useLaunch(state => state.markCoversReady);
  // The launch waits for Reading now's first covers; with none on it there is nothing to wait for.
  useEffect(() => {
    if (loaded && readingCount === 0) markCoversReady();
  }, [loaded, readingCount, markCoversReady]);

  const piles = useMemo(
    () =>
      LOWER_PILES.map(status => {
        const pile = pileOf(books, status);
        return { status, count: pile.length, ...pilePreview(pile) };
      }),
    [books],
  );
  const sessions = useMemo(
    () => (book ? sessionsOf(allSessions, book.id) : []),
    [allSessions, book],
  );
  // Newest first, with each session's notes.
  const history = useMemo(
    () => (book ? allSessions.filter(s => s.bookId === book.id).reverse() : []),
    [allSessions, book],
  );
  const timeZone = deviceTimeZone();
  const stats = book
    ? bookStats(book.totalPages, sessions, Date.now(), timeZone, book.pageFloor)
    : null;
  const totals = useMemo(
    () => readingTotals(allSessions, Date.now(), timeZone),
    [allSessions, timeZone],
  );
  // Newest first.
  const earlierReads = useMemo(
    () => (book ? reads.filter(r => r.bookId === book.id).reverse() : []),
    [reads, book],
  );
  const year = Number(localDate(Date.now(), timeZone).slice(0, 4));
  const finishedThisYear = useMemo(
    () => finishedInYear(books, reads, year, timeZone),
    [books, reads, year, timeZone],
  );
  const sharedWith = book ? circlesOfBook(links, circles, book.id) : [];
  const last = lastRead(
    sessions.map(session => session.endedAt),
    Date.now(),
    timeZone,
  );

  const scrollTop = route.params?.scrollTop;
  useEffect(() => {
    if (scrollTop) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [scrollTop]);

  const addBook = () => navigation.navigate('AddBook');
  const scanBook = () => navigation.navigate('ScanBook');
  // The starter library (Stoddle picks): asks first, since it fills every shelf at once. Their
  // covers aren't bundled (Open Library's licence): they come on their own unless Internet is
  // Never (2026-12-05), and once had are kept for good.
  const consent = useLookupConsent();
  // The one cover run gets them, in Shelf's order, with every other book (2026-12-16).
  const fetchPickCovers = () =>
    sweepCovers().catch(failure => console.warn('[picks]', failure));
  // Curated from the active profile's genres (2026-12-16).
  const genres = useProfiles(state => state.active()?.genres ?? NO_GENRES);
  const addPicks = () =>
    ask({
      message: picksMessage(genres, choosePicks(genres, PICKS_CATALOG).length),
      action: {
        title: 'Add Books',
        onPress: () => {
          (async () => {
            const { missingCovers } = await useLibrary.getState().addPicks(genres);
            if (missingCovers > 0 && coversAllowed(consent.choice))
              await fetchPickCovers();
          })().catch(failure => console.warn('[picks]', failure));
        },
      },
    });
  // A pick's cover that didn't come (offline, say) is tried again here, unless Internet is Never.
  const picksWaiting = useLibrary(state =>
    state.books.some(b => b.pick && !state.covers[b.id]),
  );
  const coversTried = useRef(false);
  useEffect(() => {
    if (!picksWaiting || !coversAllowed(consent.choice) || coversTried.current)
      return;
    coversTried.current = true;
    fetchPickCovers();
  });
  // Every other book with no cover gets one when Open Library has it (2026-12-04), asked again
  // each time Shelf opens (2026-12-05).
  const [shelfInFront, setShelfInFront] = useState(
    () => navigation.isFocused?.() ?? true,
  );
  useEffect(() => {
    // Drawn outside a navigator (a test, say), Shelf counts as in front.
    if (typeof navigation.addListener !== 'function') return;
    const on = navigation.addListener('focus', () => setShelfInFront(true));
    const off = navigation.addListener('blur', () => setShelfInFront(false));
    return () => {
      on();
      off();
    };
  }, [navigation]);
  useMissingCovers(shelfInFront);
  // Log's own gems (0.12.0): the bell, with Shelf's number, then adding a book.
  const waiting = useTabBadges().Log?.gems?.notifications ?? 0;
  const dialScrollAt = useDialScrollAt();
  const mistAt = useMistScrollAt();
  // The basics starts here after onboarding, once the dial's intro has finished.
  useWalkthroughVisit('LogHome');
  // Reading now's shelf: the first book's walkthrough (it replaced the cover's swipe hint).
  const coverTarget = useWalkthroughTarget('reading.cover');
  useDialPageGems(
    navigation,
    tabGems(
      'Log',
      {
        notifications: () => navigation.navigate('Notifications'),
        scan: scanBook,
        add: addBook,
      },
      { notifications: waiting },
    ),
  );

  if (loaded && books.length === 0) {
    return (
      <EmptyState
        icon={LogIcon}
        title="Your library is empty"
        text="Scan the book you're reading now, bring your library from another app, or start with books picked for you."
      >
        <Button title="Scan your first book" onPress={scanBook} />
        <Button
          title="Import a library"
          variant="plain"
          onPress={() => navigation.navigate('Import')}
        />
        <Button title="Add Stoddle picks" variant="plain" onPress={addPicks} />
        <Pressable
          accessibilityRole="button"
          onPress={addBook}
          hitSlop={spacing.sm}
          style={styles.typeIt}
        >
          <Text style={styles.typeItText}>Or type a book in</Text>
        </Pressable>
        {sheet}
      </EmptyState>
    );
  }

  if (!book || !stats) return <View style={styles.scroll} />;

  const isReading = book.status === 'reading';
  // The painting of a circle the middle book is read in, behind all of Reading now (0.11.0;
  // sharp, placed and feathered since 0.11.1).
  const painting = isReading ? readingPainting(sharedWith) : null;

  /** Opens Log reading for a book, from its cover when it is on screen. */
  function openLogFor(id: string, from: Rect | null = null) {
    openLogPage(id, { from });
  }

  /** A swipe on the Reading now cover: down logs reading (or asks for the page count), up opens View more, or closes it when open. */
  function swipe(intent: 'log' | 'more', from: Rect | null = null) {
    if (intent === 'more') {
      setMoreOpen(open => !open);
      return;
    }
    if (!book) return;
    openLogFor(book.id, from);
  }

  /** Holding a cover opens its Edit menu. */
  function holdBook(id: string) {
    const target = books.find(b => b.id === id);
    if (target) openMenu(target);
  }

  function openBook(id: string, from: Rect | null) {
    navigation.navigate('Book', { id, from });
  }

  return (
    <View style={styles.scroll}>
      <ScrollView
        ref={scrollRef}
        testID="log-scroll"
        scrollEventThrottle={MIST_THROTTLE}
        onScroll={event => {
          dialScrollAt(event.nativeEvent.contentOffset.y);
          mistAt(event.nativeEvent.contentOffset.y);
          const past = event.nativeEvent.contentOffset.y > spacing.sm;
          if (past !== scrolled) setScrolled(past);
        }}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: dialPad },
        ]}
      >
        <View
          style={styles.readingNow}
          testID="reading-now"
          onLayout={event => {
            if (!moreOpen) setClosedHeight(event.nativeEvent.layout.height);
          }}
        >
          {painting !== null ? (
            <Animated.View
              key={painting.id}
              testID="reading-now-painting"
              pointerEvents="none"
              // No fade on the first draw, so nothing moves at launch; a change of circle cross-fades.
              entering={
                reduceMotion || !paintingSeen.current
                  ? undefined
                  : FadeIn.duration(PAINTING_FADE_MS)
              }
              exiting={
                reduceMotion ? undefined : FadeOut.duration(PAINTING_FADE_MS)
              }
              style={[
                styles.painting,
                { top: -(insets.top + spacing.sm) },
                closedHeight > 0 && [
                  styles.paintingHeld,
                  { height: closedHeight + insets.top + spacing.sm },
                ],
              ]}
            >
              <PaintingBackdrop
                id={painting.id}
                focus={painting.focus}
                feather
              />
            </Animated.View>
          ) : null}
          <LogoEgg />
          <View
            ref={coverTarget.ref}
            onLayout={coverTarget.onLayout}
            style={styles.shelfBand}
          >
            <Text style={styles.groupHeader} accessibilityRole="header">
              {PILE_TITLES.reading}
            </Text>
            <BookShelf
              label={PILE_TITLES.reading}
              covers={covers}
              books={reading}
              selectedId={book.id}
              onSelect={select}
              onOpen={openBook}
              onHold={holdBook}
              end={{ kind: 'add', label: 'Add a book', onPress: addBook }}
              onCoversReady={markCoversReady}
              size="reading"
              onSwipe={swipe}
              moreOpen={moreOpen}
              focus={shelfFocus}
              glow={isReading ? sharedWith[0]?.binding ?? null : null}
            />
          </View>

          <BookTiles
            expanded={moreOpen}
            onExpand={setMoreOpen}
            history={
              <View style={styles.historyBlock}>
                {(isReading || history.length > 0 || error) && (
                  <Group
                    header="History"
                    footer={
                      error ??
                      (history.length === 0
                        ? 'Sessions you log appear here. Tap one to change or delete it.'
                        : null)
                    }
                    footerTone={error ? 'danger' : 'muted'}
                  >
                    {history.map(session => (
                      <Row
                        key={session.id}
                        title={`Pages ${session.startPage}–${session.endPage}`}
                        subtitle={[
                          notesLine(session.notes),
                          sessionLine(session),
                          formatDateTime(session.endedAt),
                        ]}
                        chevron
                        onPress={() => {
                          setError(null);
                          openLogPage(book.id, {
                            as: { mode: 'edit', session },
                          });
                        }}
                      />
                    ))}
                  </Group>
                )}

                {earlierReads.length > 0 && (
                  <Group header="Earlier reads">
                    {earlierReads.map(read => (
                      <Row
                        key={read.finishedAt}
                        title={
                          read.stoppedPage === null
                            ? `Finished ${formatDate(
                                localDate(read.finishedAt, timeZone),
                              )}`
                            : `Stopped on page ${
                                read.stoppedPage
                              }, ${formatDate(
                                localDate(read.finishedAt, timeZone),
                              )}`
                        }
                        subtitle={[
                          ratingText(read.rating),
                          read.reason,
                          read.review,
                        ]}
                      />
                    ))}
                  </Group>
                )}
              </View>
            }
            book={book}
            page={stats.page}
            progress={stats.progress}
            binding={coverOf(book)}
            details={details[book.id]}
            sharedWith={sharedWith}
            lastRead={last}
            onOpenCircle={id => openCircleFrom(navigation, id)}
            fade={shelfFocus}
            timeZone={timeZone}
            extra={
              book.totalPages === 0 && isReading ? (
                <Button
                  title="Add the page count"
                  variant="plain"
                  onPress={() =>
                    navigation.navigate('EditBook', {
                      id: book.id,
                      focus: 'pages',
                    })
                  }
                />
              ) : undefined
            }
            more={
              <>
                {(isReading || history.length > 0) && (
                  <BookStatsGrid stats={stats} />
                )}
                <ReadingStatsGrid
                  minutesThisWeek={totals.minutesThisWeek}
                  streak={totals.streak}
                  weekly={totals.weekly}
                  year={year}
                  finishedThisYear={finishedThisYear}
                  goal={goal}
                  onGoal={() => setEditingGoal(true)}
                />
              </>
            }
          />

          {book.status === 'finished' && (
            <Group>
              <Row
                title="Your rating"
                subtitle={[ratingText(book.rating) ?? 'Not rated', book.review]}
                chevron
                onPress={() => startFinish(book, 'rate')}
              />
            </Group>
          )}
          {book.status === 'dnf' && (
            <Group>
              <Row
                title="Why you stopped"
                subtitle={book.dnfReason ?? 'No reason given'}
                chevron
                onPress={() => startStop(book)}
              />
            </Group>
          )}

          <ShelfBend />
        </View>

        {piles.map(
          pile =>
            pile.count > 0 && (
              <View key={pile.status} style={styles.shelfBand}>
                <Text style={styles.groupHeader} accessibilityRole="header">
                  {`${PILE_TITLES[pile.status]} · ${pile.count}`}
                </Text>
                <BookShelf
                  label={PILE_TITLES[pile.status]}
                  covers={covers}
                  books={pile.shown}
                  onOpen={openBook}
                  onHold={holdBook}
                  caption={item => [item.title, item.author]}
                  end={
                    pile.more > 0
                      ? {
                          kind: 'more',
                          label: `See all ${pile.count}`,
                          count: pile.count,
                          onPress: () =>
                            navigation.navigate('Pile', {
                              status: pile.status,
                            }),
                        }
                      : undefined
                  }
                />
              </View>
            ),
        )}

        <LentShelf />

        {sheets}

        <GoalPrompt
          visible={editingGoal}
          onClose={() => setEditingGoal(false)}
        />
      </ScrollView>
      {sheet}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  typeIt: { alignSelf: 'center', paddingVertical: spacing.xs },
  typeItText: { ...type.body, color: colors.faded },
  scroll: { flex: 1, backgroundColor: colors.paper },
  // Compact since 0.11.0 (at the user's request): md between sections, not lg.
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  flex: { flex: 1 },
  shelfBand: { gap: 6, marginHorizontal: -spacing.md },
  /** Reading now, from the logo to the bend: the painting lies behind all of it. */
  readingNow: { gap: spacing.md },
  /** To the screen's top and edges; it ends where the bend is with View more closed. */
  painting: {
    position: 'absolute',
    left: -spacing.md,
    right: -spacing.md,
    bottom: 0,
  },
  /** Once that height is known, it holds the painting instead of the foot of Reading now. */
  paintingHeld: { bottom: 'auto' },
  historyBlock: { gap: spacing.md, marginTop: spacing.sm },
  groupHeader: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
}));
