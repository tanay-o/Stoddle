// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Log: your library and your reading. The curved shelf of books you're reading, the chosen book
 * with its timer, stats and history, your reading across every book, and the other piles on
 * shelves of their own: Reading next, Want to read, Finished and Didn't finish, ten of each with See all,
 * and at the very bottom Borrowed and Lent, while a book is borrowed or lent out (`loans/`).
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

import { coverColoursLater, knownCoverColours } from '../../data/coverColours';
import { bindingForTitle } from '../../domain/bindings';
import { coverLight } from '../../domain/coverLight';
import {
  bookStats,
  picksShelf,
  pileOf,
  pilePreview,
  readingTotals,
} from '../../domain/library';
import type { Rect } from '../../domain/coverFlight';
import type { LibraryBook } from '../../domain/library';
import { lastRead } from '../../domain/lastRead';
import { borrowedOn, copyOf } from '../../domain/loans';
import { onPicksShelf, quotedPick } from '../../domain/picks';
import { localDate } from '../../domain/week';
import { useCircles } from '../../stores/circles';
import {
  sessionsOf,
  sweepCovers,
  useLibrary,
  useShownBooks,
} from '../../stores/library';
import { useLaunch } from '../../stores/launch';
import { useLoans, useShelfBooks } from '../../stores/loans';
import { deviceTimeZone } from '../../stores/stats';
import { ActionSheet } from '../../ui/ActionSheet';
import { PaintingBackdrop } from '../../ui/PaintingBackdrop';
import { Button } from '../../ui/Button';
import { useShelfTabs } from '../../stores/bookTabs';
import { usePreparedBook } from './preparedBook';
import { formatDate } from '../../ui/format';
import { Group, Row } from '../../ui/Group';
import { BarcodeIcon, SearchIcon } from '../../ui/icons';
import { OwnedBadge } from '../../ui/OwnedBadge';
import { bindings, makeStyles, shelfBend, spacing } from '../../ui/theme';
import { newBookTop } from '../menuTop';
import { tabGems } from '../tabGems';
import { useTabBadges } from '../useTabBadges';
import { useLookupConsent } from '../lookupConsent';
import { PicksOffer } from '../PicksOffer';
import { usePicks } from '../usePicks';
import { coversAllowed } from '../../domain/look';
import { startIndex } from '../../domain/shelf';
import { useDialPageGems, useDialScrollAt } from '../dialPageGems';
import { openLogFor as openLogPage } from './openLog';
import type { LogParams } from './LogNavigator';
import { circlesOfBook, openCircleFrom, readingPainting } from './bookCircles';
import { BorrowedShelf } from '../loans/BorrowedShelf';
import { LentShelf } from '../loans/LentShelf';
import { useMissingCovers } from './useMissingCovers';
import { BookShelf } from './BookShelf';
import { BookTiles } from './BookTiles';
import { DoubledBook } from './DoubledBook';
import { LogoEgg } from './LogoEgg';
import { MoreCoversLine } from './MoreCoversLine';
import { BookStatsGrid, ReadingStatsGrid } from './StatGrids';
import { SessionHistory } from './SessionHistory';
import { ShelfBend } from './ShelfBend';
import { ShelfHeading } from './ShelfHeading';
import { useBookActions } from './useBookActions';
import { LOWER_PILES, PICKS_TITLE, PILE_TITLES, ratingText } from './piles';
import { useDialInset } from '../../ui/dialInset';
import { MIST_THROTTLE, useMistScrollAt } from '../../ui/mistScroll';
import { useConfirm } from '../../ui/useConfirm';
import { useWalkthroughTarget } from '../walkthrough/targets';
import { useWalkthroughVisit } from '../walkthrough/useWalkthroughVisit';

/** How long the circle's painting behind Reading now takes to fade in or out. */
const PAINTING_FADE_MS = 400;

/** How long Log rests on a book before reading its cover's colours, after the shelf settles. */
const WARM_COLOURS_AFTER_MS = 600;

type Props = NativeStackScreenProps<LogParams, 'LogHome'>;

const coverOf = (book: LibraryBook) =>
  book.binding ?? bindingForTitle(book.title);

export function LogScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const insets = useSafeAreaInsets();
  const books = useShelfBooks();
  /** Every copy is with a friend: Lent is the only shelf. */
  const allLent = useShownBooks().length > 0 && books.length === 0;
  /** Every book, with the picks whose covers aren't here yet. */
  const held = useLibrary(state => state.books.length);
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
  const [moreOpen, setMoreOpen] = useState(false);
  // Past the top, a paper fade keeps text from showing under the status bar.
  const [scrolled, setScrolled] = useState(false);
  /** Reading now's height with View more closed: the painting keeps it when View more opens. */
  const [closedHeight, setClosedHeight] = useState(0);
  const reduceMotion = useReducedMotion();
  const reads = useLibrary(state => state.reads);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  /** How present Reading now's middle book is: its heading and the glow fade with it. */
  const shelfFocus = useSharedValue(1);

  const reading = useMemo(() => pileOf(books, 'reading'), [books]);
  /** Where the middle book stood, so its neighbour takes its place when it leaves the shelf. */
  const middleAt = useRef<number | null>(null);
  const chosenAt = reading.findIndex(b => b.id === selectedId);
  // The middle book is always one on Reading now, so the cover there and the lines under it are
  // never two different books (2026-12-26). With none on it, the chosen book shows alone.
  const book =
    reading[
      chosenAt >= 0
        ? chosenAt
        : Math.min(
            middleAt.current ?? startIndex(reading.length),
            reading.length - 1,
          )
    ] ??
    books.find(b => b.id === selectedId) ??
    books[0] ??
    null;
  const bookAt = book ? reading.indexOf(book) : -1;
  useEffect(() => {
    if (bookAt >= 0) middleAt.current = bookAt;
  }, [bookAt]);
  /** Set once Log has drawn a book, so a painting there from the start doesn't fade in at launch. */
  const paintingSeen = useRef(false);
  const hasBook = book !== null;
  useEffect(() => {
    if (hasBook) paintingSeen.current = true;
  });
  // Read the middle book's cover colours while Log rests, so its book view opens with them.
  const selectedCover = book ? covers[book.id] : undefined;
  const loans = useLoans(state => state.loans);
  /** Whose copy the middle book is, when it is borrowed. */
  const lender = book ? borrowedOn(loans, book.id) : null;
  const ownedInFront =
    book?.status === 'reading' &&
    (book.owned === true ||
      quotedPick(book) !== null ||
      (book.borrowed === true && lender !== null));
  const [, setColoursRead] = useState(0);
  useEffect(() => {
    if (!selectedCover) return;
    let live = true;
    // One you own shows its colour behind it, so that is read without waiting.
    const idle = setTimeout(
      () => {
        const before = knownCoverColours(selectedCover);
        coverColoursLater(selectedCover)
          .then(() => {
            if (live && before === null) setColoursRead(n => n + 1);
          })
          .catch(() => {});
      },
      ownedInFront ? 0 : WARM_COLOURS_AFTER_MS,
    );
    return () => {
      live = false;
      clearTimeout(idle);
    };
  }, [selectedCover, ownedInFront]);
  const tabs = useShelfTabs();
  usePreparedBook(ownedInFront ? book.id : null);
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
  const starters = useMemo(() => {
    const all = picksShelf(books);
    return { count: all.length, ...pilePreview(all) };
  }, [books]);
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
    ? bookStats(book.totalPages, sessions, Date.now(), timeZone, book)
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

  // The plus asks which way first (the user's design, 2026-12-26).
  const [adding, setAdding] = useState(false);
  const afterAdding = useRef<(() => void) | null>(null);
  const addBook = () => setAdding(true);
  const scanBook = () => navigation.navigate('ScanBook');
  const addMenu = (
    <ActionSheet
      visible={adding}
      title="Add a book"
      top={newBookTop('Which way is easier?')}
      actions={[
        {
          title: 'Type it in',
          detail: 'Find it by title, author or ISBN',
          Icon: SearchIcon,
          onPress: () => {
            afterAdding.current = () => navigation.navigate('Search');
          },
        },
        {
          title: 'Scan it',
          detail: 'The barcode on its back',
          Icon: BarcodeIcon,
          onPress: () => {
            afterAdding.current = scanBook;
          },
        },
      ]}
      onClose={() => setAdding(false)}
      // iOS opens no screen while the menu is still closing.
      onDismissed={() => {
        const run = afterAdding.current;
        afterAdding.current = null;
        run?.();
      }}
    />
  );
  // The starter library (Stoddle picks).
  const picks = usePicks(ask);
  const consent = useLookupConsent();
  // The one cover run gets them, in Shelf's order, with every other book (2026-12-16).
  const fetchPickCovers = () =>
    sweepCovers().catch(failure => console.warn('[picks]', failure));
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
  // Log's own gems (0.12.0): the bell, with Shelf's number, Search (1.2), then adding a book.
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
        search: () => navigation.navigate('Search'),
        scan: scanBook,
        add: addBook,
      },
      { notifications: waiting },
    ),
  );

  if (loaded && books.length === 0) {
    return (
      <View style={styles.scroll}>
        <ScrollView
          testID="empty-shelf"
          contentContainerStyle={[
            styles.content,
            styles.empty,
            { paddingTop: insets.top + spacing.lg, paddingBottom: dialPad },
          ]}
        >
          <Text style={styles.emptyTitle} accessibilityRole="header">
            {allLent
              ? 'Your books are all with friends'
              : 'Nothing on your shelf yet'}
          </Text>
          {allLent ? null : held > 0 ? (
            // Picks added offline, say: each comes with its cover.
            <Text style={styles.emptyText}>
              {coversAllowed(consent.choice)
                ? 'Your Stoddle picks show here once their covers have arrived. That needs the internet.'
                : "Your Stoddle picks show here once their covers have arrived. Internet lookups are off, so they can't come yet. You can turn them on in Settings."}
            </Text>
          ) : (
            <PicksOffer onAdd={picks.add} />
          )}
          {allLent ? (
            <LentShelf />
          ) : (
            <Text style={styles.emptyText}>Or start with your own</Text>
          )}
          <Button
            title={allLent ? 'Scan a book' : 'Scan your first book'}
            variant="plain"
            onPress={scanBook}
          />
          <Button
            title="Import your books"
            variant="plain"
            onPress={() => navigation.navigate('Import')}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('Search')}
            hitSlop={spacing.sm}
            style={styles.typeIt}
          >
            <Text style={styles.typeItText}>Or type one in</Text>
          </Pressable>
        </ScrollView>
        {sheet}
        {addMenu}
        {picks.sheet}
      </View>
    );
  }

  if (!book || !stats) return <View style={styles.scroll} />;

  const isReading = book.status === 'reading';
  // The painting of a circle the middle book is read in, behind all of Reading now (0.11.0;
  // sharp, placed since 0.11.1, crisp and cut along the bend since 1.2).
  const painting = isReading ? readingPainting(sharedWith) : null;
  // A book you own gives off a faint light of its cover's colour (1.2), or its cloth's with no cover.
  const light = ownedInFront
    ? coverLight(
        selectedCover
          ? knownCoverColours(selectedCover) ?? []
          : [bindings[coverOf(book)].light],
      )
    : null;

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

  const picksBand =
    starters.count > 0 ? (
      <View style={styles.shelfBand}>
        <ShelfHeading
          shelf="picks"
          title={PICKS_TITLE}
          count={starters.count}
        />
        <BookShelf
          tabs={tabs}
          label={PICKS_TITLE}
          covers={covers}
          books={starters.shown}
          onOpen={openBook}
          onHold={holdBook}
          smallCaption
          caption={item => [item.title, item.author]}
          end={
            starters.more > 0
              ? {
                  kind: 'more',
                  label: `See all ${starters.count}`,
                  count: starters.count,
                  onPress: () => navigation.navigate('Pile', { picks: true }),
                }
              : undefined
          }
        />
      </View>
    ) : null;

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
                foot={PAINTING_FOOT}
              />
            </Animated.View>
          ) : null}
          <LogoEgg />
          <MoreCoversLine />
          <View
            ref={coverTarget.ref}
            onLayout={coverTarget.onLayout}
            style={styles.shelfBand}
          >
            <ShelfHeading shelf="reading" title={PILE_TITLES.reading} />
            <BookShelf
              tabs={tabs}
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
              light={light}
            />
          </View>

          {/* With nothing on Reading now, a book on the picks' own shelf isn't being read. */}
          {onPicksShelf(book) ? null : (
            <BookTiles
              expanded={moreOpen}
              onExpand={setMoreOpen}
              history={
                <View style={styles.historyBlock}>
                  {(isReading || history.length > 0 || error) && (
                    <SessionHistory
                      sessions={history}
                      error={error}
                      onOpen={session => {
                        setError(null);
                        openLogPage(book.id, { as: { mode: 'edit', session } });
                      }}
                    />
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
              badge={
                lender ? (
                  <OwnedBadge label={copyOf(lender)} />
                ) : book.stoddle ? (
                  <OwnedBadge label="Stoddle pick" />
                ) : null
              }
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
                  />
                </>
              }
            />
          )}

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

        <DoubledBook />

        {/* Stoddle picks sits under Reading next, whether or not that has books (2026-12-26). */}
        {piles.map(pile => (
          <React.Fragment key={pile.status}>
            {pile.count > 0 && (
              <View style={styles.shelfBand}>
                <ShelfHeading
                  shelf={pile.status}
                  title={PILE_TITLES[pile.status]}
                  count={pile.count}
                />
                <BookShelf
                  tabs={tabs}
                  label={PILE_TITLES[pile.status]}
                  covers={covers}
                  books={pile.shown}
                  onOpen={openBook}
                  onHold={holdBook}
                  smallCaption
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
            )}
            {pile.status === 'next' ? picksBand : null}
          </React.Fragment>
        ))}

        <BorrowedShelf tabs={tabs} onOpen={openBook} onHold={holdBook} />
        <LentShelf />

        {sheets}
      </ScrollView>
      {sheet}
      {addMenu}
    </View>
  );
}

/**
 * Where the bend's ends lie above the painting's foot: the painting ends with Reading now, whose
 * last line is the bend's box, hanging `spacing.sm` past it, with the line 1 pt from its top.
 */
const PAINTING_FOOT = {
  rise: shelfBend.height - spacing.sm - 1,
  dip: shelfBend.dip,
};

const useStyles = makeStyles((colors, type) => ({
  empty: { flexGrow: 1, justifyContent: 'center' },
  emptyTitle: { ...type.headline2, color: colors.ink, textAlign: 'center' },
  emptyText: { ...type.body, color: colors.faded, textAlign: 'center' },
  typeIt: { alignSelf: 'center', paddingVertical: spacing.xs },
  typeItText: { ...type.body, color: colors.faded },
  scroll: { flex: 1, backgroundColor: colors.paper },
  // Compact since 0.11.0 (at the user's request): md between sections, not lg.
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  flex: { flex: 1 },
  shelfBand: { gap: spacing.xs, marginHorizontal: -spacing.md },
  /** Reading now, from the logo to the bend: the painting lies behind all of it. */
  readingNow: { gap: spacing.sm },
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
}));
