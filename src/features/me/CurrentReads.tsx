// SPDX-License-Identifier: AGPL-3.0-or-later
/** The books you're reading (1.1, F16), on Me under the calendar: covers with how far you are. */
import React from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { bindingForTitle } from '../../domain/bindings';
import { bookPage, pileOf } from '../../domain/library';
import type { LibraryBook } from '../../domain/library';
import { progress } from '../../domain/stats';
import type { LibrarySession } from '../../stores/library';
import { ProgressBar } from '../../ui/ProgressBar';
import { makeStyles, spacing } from '../../ui/theme';
import { MyCover } from '../MyCover';
import { holdBook } from '../holdBook';
import { useCoverBoxes } from '../useCoverBoxes';

/** From this text size the books go under each other, so their titles have room. */
const STACK_FROM = 1.6;
/** A title has at least this, under a narrow book. */
const TITLE_ROOM = 72;

export function CurrentReads({
  books,
  sessions,
  covers,
  onBook,
}: {
  books: LibraryBook[];
  sessions: LibrarySession[];
  covers: Record<string, string>;
  onBook: (id: string) => void;
}) {
  const styles = useStyles();
  const stacked = useWindowDimensions().fontScale >= STACK_FROM;
  const reading = pileOf(books, 'reading');
  const { boxes, tallest } = useCoverBoxes(
    'shelf',
    reading.map(({ id }) => ({ id, image: covers[id] })),
  );
  if (reading.length === 0) return null;

  const items = reading.map((book, at) => {
    const page = bookPage(
      book,
      sessions.filter(s => s.bookId === book.id),
    );
    const place =
      book.totalPages > 0 ? `${page} of ${book.totalPages}` : `Page ${page}`;
    return (
      <Pressable
        key={book.id}
        accessibilityRole="button"
        accessibilityLabel={`${book.title}, ${
          book.totalPages > 0 ? `page ${place}` : place
        }`}
        onPress={() => onBook(book.id)}
        {...holdBook(book.id)}
        style={({ pressed }) => [
          stacked
            ? styles.line
            : [styles.item, { width: Math.max(TITLE_ROOM, boxes[at]!.width) }],
          pressed && styles.pressed,
        ]}
      >
        <View style={!stacked && [styles.stand, { height: tallest }]}>
          <MyCover
            bookId={book.id}
            binding={book.binding ?? bindingForTitle(book.title)}
            size={stacked ? 'title' : 'shelf'}
            title={book.title}
            image={covers[book.id]}
          />
        </View>
        <View style={[styles.text, stacked && styles.textStacked]}>
          <Text style={styles.title} numberOfLines={stacked ? undefined : 1}>
            {book.title}
          </Text>
          {book.totalPages > 0 && (
            <ProgressBar thin value={progress(page, book.totalPages)} />
          )}
          <Text style={styles.place}>{place}</Text>
        </View>
      </Pressable>
    );
  });

  return (
    <View style={styles.section} testID="current-reads">
      <Text style={styles.heading} accessibilityRole="header">
        Current reads
      </Text>
      {stacked ? (
        <View style={styles.lines}>{items}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.row}
        >
          {items}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  pressed: { backgroundColor: colors.pressed },
  section: { gap: spacing.sm },
  heading: {
    ...type.headline,
    color: colors.ink,
    paddingHorizontal: spacing.md,
  },
  // Room under the covers for their shadow.
  row: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  item: { gap: spacing.sm },
  /** The covers stand on one line, and the titles start on one. */
  stand: { justifyContent: 'flex-end' },
  lines: { gap: spacing.md, paddingHorizontal: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  text: { gap: spacing.xs },
  textStacked: { flex: 1 },
  title: {
    ...type.footnote,
    color: colors.ink,
    fontFamily: fonts.semiBold,
  },
  place: { ...type.caption, color: colors.faded },
}));
