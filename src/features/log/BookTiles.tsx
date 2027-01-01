// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's details. On Log: the title on one line (scrolling when it is too long), the author
 * under it, and a line of how far you are through the book. An arrow, which stays where it is, opens
 * with a fade and a glide a 2 × 2 bento of small tiles (when you last read it, your edition, when you started and the circles it counts in, as small badges), then your rating, the ISBN, the circles by
 * name, its genres and a few subjects, the description, then whatever the screen adds and the history. The book
 * view shows it open, with no heading: it has its own over the tiles.
 */
import React, { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import type { BindingName } from '../../domain/bindings';
import { bookGenres, bookSubjects, pickedFor } from '../../domain/bookGenres';
import type { BookDetails } from '../../domain/bookLookup';
import { languageName, readableSubjects } from '../../domain/bookLookup';
import { hasFacts, sizeLine } from '../../domain/editionFacts';
import { isbnOfImport } from '../../domain/importCsv';
import type { LastRead } from '../../domain/lastRead';
import { sourceLine } from '../../domain/otherLibraries';
import type { LibraryBook } from '../../domain/library';
import { localDate } from '../../domain/week';
import { CircleBadges } from '../../ui/CircleBadges';
import type { BadgeCircle } from '../../ui/CircleBadges';
import { formatDate } from '../../ui/format';
import { ChevronDownIcon } from '../../ui/icons';
import { Marquee } from '../../ui/Marquee';
import { duration, ease } from '../../ui/motion';
import { ProgressBar } from '../../ui/ProgressBar';
import {
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { PILE_TITLES, ratingText } from './piles';

export function BookTiles({
  book,
  page,
  progress,
  binding,
  details,
  sharedWith,
  lastRead,
  onOpenCircle,
  fade,
  timeZone,
  open: startOpen = false,
  always = false,
  badge,
  extra,
  more,
  history,
  expanded,
  onExpand,
}: {
  book: LibraryBook;
  page: number;
  progress: number;
  binding: BindingName;
  details: BookDetails | undefined;
  /** The circles this book counts in. */
  sharedWith: BadgeCircle[];
  /** When the book was last read, for its tile. */
  lastRead: LastRead;
  /** A circle's badge was tapped. */
  onOpenCircle?: (id: string) => void;
  /**
   * Log's heading follows the shelf: 1 with a book at rest in the middle, 0 while the shelf is
   * between books, so the title fades out and the next one fades in as it lands.
   */
  fade?: SharedValue<number>;
  timeZone: string;
  /** Starts with More open. */
  open?: boolean;
  /**
   * Always open, with no title tile and no View more: the book view, which shows the title over
   * the tiles already.
   */
  always?: boolean;
  /** Under the author on Log: whose copy a borrowed book is. */
  badge?: ReactNode;
  /** Under the Last read tile: Add the page count, or the running timer. */
  extra?: ReactNode;
  /** More inside View more, after the book's own tiles: Log's stats grids. */
  more?: ReactNode;
  /** Last inside View more: the book's history and earlier reads, on Log. */
  history?: ReactNode;
  /** View more open, when the screen holds it (a swipe up opens it). */
  expanded?: boolean;
  onExpand?: (open: boolean) => void;
}) {
  const styles = useStyles();
  const headingStyle = useAnimatedStyle(() => {
    const f = fade ? fade.value : 1;
    return { opacity: f, transform: [{ translateY: (1 - f) * 4 }] };
  });
  const [opened, setOpened] = useState(startOpen);
  const held = expanded !== undefined;
  const open = always || (held ? expanded : opened);
  const setOpen = (next: boolean) => {
    if (!held) setOpened(next);
    onExpand?.(next);
  };
  const [allText, setAllText] = useState(false);
  const isbn = book.isbn ?? isbnOfImport(book);
  const isReading = book.status === 'reading';
  const { genres, subjects } = useMemo(() => {
    const said = readableSubjects(details?.subjects);
    const kinds = bookGenres({
      subjects: said,
      published: details?.published,
      known: pickedFor(book.olWork),
    });
    return { genres: kinds, subjects: bookSubjects(said, kinds, book.title) };
  }, [details?.subjects, details?.published, book.olWork, book.title]);
  const edition = hasFacts(details?.edition) ? details!.edition! : null;
  const published = [details?.publisher, details?.published]
    .filter(Boolean)
    .join(', ');
  const editionText = [
    [edition?.publisher, edition?.year].filter(Boolean).join(', '),
    edition?.language ? languageName(edition.language) : '',
  ]
    .filter(Boolean)
    .join('\n');
  const formatText = [edition?.format, sizeLine(edition?.size ?? null)]
    .filter(Boolean)
    .join('\n');
  const series = details?.series;

  const lastTile = (
    <Tile key="last" label="Last read" bento={!always}>
      <Text
        style={lastRead.kind === 'never' ? styles.quiet : styles.value}
        numberOfLines={2}
      >
        {lastReadText(lastRead)}
      </Text>
      {extra}
    </Tile>
  );
  const editionTile = (
    <Tile
      key="edition"
      label={editionText ? 'Your edition' : 'Published'}
      bento={!always}
    >
      <Text style={editionText || published ? styles.value : styles.quiet}>
        {editionText || published || 'Not looked up yet'}
      </Text>
    </Tile>
  );
  const startedTile = (
    <Tile
      key="started"
      label={isReading ? 'Started' : 'Shelf'}
      bento={!always}
    >
      <Text style={styles.value} numberOfLines={2}>
        {isReading
          ? book.startedAt
            ? formatDate(localDate(book.startedAt, timeZone))
            : 'Not yet'
          : PILE_TITLES[book.status]}
      </Text>
    </Tile>
  );
  const countsTile = (
    <Tile key="counts" label="Counts in" bento={!always}>
      {sharedWith.length === 0 ? (
        <Text style={styles.value} numberOfLines={2}>
          Only this phone
        </Text>
      ) : (
        <CircleBadges circles={sharedWith} onOpen={onOpenCircle} />
      )}
    </Tile>
  );
  /** A tile only for what is known, so a little-known book has no row of blanks (2026-12-30). */
  const known = (label: string, value: string | null | undefined) =>
    value ? (
      <Tile key={label} label={label}>
        <Text style={styles.value}>{value}</Text>
      </Tile>
    ) : null;
  const seriesTile = known(
    'Series',
    series &&
      [series.name, series.number ? `Book ${series.number}` : null]
        .filter(Boolean)
        .join('\n'),
  );
  const originalTile = known('Original title', edition?.originalTitle);
  const formatTile = known('Format', formatText);
  const small = [
    // Log opens with its four small tiles; the book view leads with what the book is.
    ...(always
      ? [
          lastTile,
          seriesTile,
          originalTile,
          editionTile,
          formatTile,
          startedTile,
          countsTile,
        ]
      : [
          lastTile,
          editionTile,
          startedTile,
          countsTile,
          seriesTile,
          originalTile,
          formatTile,
        ]),
    <Tile key="rating" label="Your rating">
      <Text style={styles.value}>{ratingText(book.rating) ?? 'Not rated'}</Text>
    </Tile>,
    <Tile key="isbn" label="ISBN">
      <Text style={[styles.value, tabular]} selectable>
        {isbn ?? 'None'}
      </Text>
    </Tile>,
    editionText ? known('First published', details?.published) : null,
  ].filter((tile): tile is React.ReactElement => tile !== null);
  // Two to a row; one left over has a row of its own.
  const rows = small.flatMap((_, i) =>
    i % 2 === 0 ? [small.slice(i, i + 2)] : [],
  );

  return (
    <View style={styles.grid}>
      {always ? null : (
        <Animated.View
          testID="reading-title"
          style={[styles.heading, headingStyle]}
        >
          <Marquee style={styles.title} header>
            {book.title}
          </Marquee>
          <Text style={styles.author} numberOfLines={1}>
            {book.author}
          </Text>
          {badge}
          <PageLine
            page={page}
            totalPages={book.totalPages}
            progress={progress}
            binding={binding}
          />
        </Animated.View>
      )}

      {always ? null : (
        <Arrow testID="details-arrow" open={open} onPress={setOpen} />
      )}

      {open && (
        <Animated.View
          style={styles.grid}
          entering={always ? undefined : FadeIn.duration(duration.standard)}
          exiting={always ? undefined : FadeOut.duration(duration.quick)}
          layout={
            always ? undefined : LinearTransition.duration(duration.standard)
          }
        >
          {rows.map(row => (
            <View key={row[0]!.key} style={styles.row}>
              {row}
            </View>
          ))}
          {!always && sharedWith.length > 0 && (
            <Tile wide label="Circles">
              <Text style={styles.value}>
                {sharedWith.map(circle => circle.name).join(', ')}
              </Text>
            </Tile>
          )}
          {genres.length > 0 && (
            <Tile wide label={genres.length > 1 ? 'Genres' : 'Genre'}>
              <Labels words={genres} strong />
            </Tile>
          )}
          {subjects.length > 0 && (
            <Tile wide label="Subjects">
              <Labels words={subjects} />
            </Tile>
          )}
          {edition?.source ? (
            <Text style={styles.source}>
              {sourceLine(
                edition.source,
                localDate(details!.fetchedAt, timeZone),
              )}
            </Text>
          ) : null}
          {details?.description ? (
            <Tile wide label="About the book">
              <Text style={styles.body} numberOfLines={allText ? undefined : 3}>
                {details.description}
              </Text>
              {!allText && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAllText(true)}
                  hitSlop={8}
                >
                  <Text style={styles.link}>Read all</Text>
                </Pressable>
              )}
            </Tile>
          ) : null}
          {more}
          {history}
          {always ? null : (
            <Arrow testID="details-arrow-end" open onPress={setOpen} />
          )}
        </Animated.View>
      )}
    </View>
  );
}

/**
 * Opens and closes the details. It turns over where it is, so a second tap in the same place closes
 * them again; another stands after them (user's request, 2026-12-27).
 */
function Arrow({
  open,
  onPress,
  testID,
}: {
  open: boolean;
  onPress: (open: boolean) => void;
  testID: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.value = withTiming(open ? 1 : 0, {
      duration: duration.standard,
      easing: ease.out,
    });
  }, [open, turn]);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => onPress(!open)}
      accessibilityLabel={open ? 'Show less' : 'Show more'}
      style={({ pressed }) => [styles.more, pressed && styles.pressed]}
      hitSlop={(sizes.minTap - sizes.rowIcon) / 2}
    >
      <Animated.View style={chevronStyle}>
        <ChevronDownIcon color={colors.buckram} size={sizes.rowIcon} />
      </Animated.View>
    </Pressable>
  );
}

export function lastReadText(last: LastRead): string {
  switch (last.kind) {
    case 'never':
      return 'Not yet';
    case 'today':
      return 'Today';
    case 'yesterday':
      return 'Yesterday';
    case 'days':
      return `${last.days} days ago`;
    case 'date':
      return formatDate(last.date);
  }
}

/**
 * How far through the book you are, as a short thin line under its title and author, with the page
 * at its end. The book view and Log both show it; it is Log's only progress bar.
 */
export function PageLine({
  page,
  totalPages,
  progress,
  binding,
}: {
  page: number;
  totalPages: number;
  progress: number;
  binding: BindingName;
}) {
  const styles = useStyles();
  if (totalPages <= 0)
    return <Text style={styles.pageNote}>No page count yet</Text>;
  return (
    <View
      style={styles.pageLine}
      accessible
      accessibilityLabel={`Page ${page} of ${totalPages}`}
    >
      <View style={styles.pageBar}>
        <ProgressBar thin value={progress} binding={binding} />
      </View>
      <Text style={styles.of}>
        {page} / {totalPages}
      </Text>
    </View>
  );
}

/** One tile of a grid: a `leaf` card with a small label over its content. */
/** Words on small labels, read out as one line. */
function Labels({
  words,
  strong = false,
}: {
  words: readonly string[];
  /** In the theme's colour: what kind of book it is. */
  strong?: boolean;
}) {
  const styles = useStyles();
  return (
    <View
      style={styles.labels}
      accessible
      accessibilityLabel={words.join(', ')}
    >
      {words.map(word => (
        <Text
          key={word}
          style={[styles.word, strong && styles.strong]}
          numberOfLines={1}
        >
          {word}
        </Text>
      ))}
    </View>
  );
}

export function Tile({
  label,
  wide,
  bento,
  children,
}: {
  label?: string;
  wide?: boolean;
  /** One of Log's four small bento tiles: tighter, with its label in capitals. */
  bento?: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View
      style={[
        styles.tile,
        wide ? styles.wide : styles.half,
        bento && styles.bento,
      ]}
      testID={bento ? 'bento-tile' : undefined}
    >
      {label ? (
        <Text style={[styles.label, bento && styles.bentoLabel]}>
          {bento ? label.toUpperCase() : label}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    // Compact since 0.11.0: row padding, not md.
    padding: spacing.row,
    gap: spacing.xs,
  },
  wide: { alignSelf: 'stretch' },
  half: { flex: 1 },
  label: { ...type.caption, color: colors.faded },
  heading: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
  },
  title: { ...type.bookTitle, color: colors.ink },
  author: { ...type.subhead, color: colors.faded },
  pageLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    alignSelf: 'stretch',
    marginTop: spacing.sm,
  },
  pageBar: { flex: 1, maxWidth: sizes.pageBar },
  pageNote: { ...type.footnote, color: colors.faded, marginTop: spacing.xs },
  bento: {
    padding: spacing.sm,
    paddingHorizontal: spacing.row,
    minHeight: sizes.bentoTile,
    justifyContent: 'flex-start',
  },
  bentoLabel: { letterSpacing: 0.6 },
  of: { ...type.footnote, ...tabular, color: colors.faded },
  value: { ...type.headline, color: colors.ink },
  labels: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  word: {
    ...type.subhead,
    color: colors.ink,
    maxWidth: '100%',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.row,
    borderRadius: radius.bubble,
    overflow: 'hidden',
    backgroundColor: colors.paper,
  },
  strong: {
    ...type.headline,
    ...{ fontSize: type.subhead.fontSize, lineHeight: type.subhead.lineHeight },
    color: colors.buckram,
    backgroundColor: colors.buckramSoft,
  },
  quiet: { ...type.subhead, color: colors.faded },
  source: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.xs,
  },
  body: { ...type.bodySerif, color: colors.ink },
  link: { ...type.subhead, color: colors.buckram },
  more: { alignSelf: 'center' },
  pressed: { opacity: 0.6 },
}));
