// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Beside a name in a circle's chat: tiny covers of the circle's books that person reads, in the
 * circle's book order, at most three and then "+2". A book with no cover shows its binding with
 * the title's first letter.
 */
import React from 'react';
import { Image, Text, View } from 'react-native';

import type { BindingName } from '../../domain/bindings';
import { bindings, makeStyles, radius, spacing, tabular } from '../../ui/theme';

export interface BadgeBook {
  id: string;
  title: string;
  cover: string | null;
  binding: BindingName;
}

/** How many badges show before "+N". */
export const MAX_BADGES = 3;
const WIDTH = 16;
const HEIGHT = 22;

export function ReaderBadges({ books }: { books: BadgeBook[] }) {
  const styles = useStyles();
  if (books.length === 0) return null;
  const more = books.length - MAX_BADGES;
  return (
    <View style={styles.row}>
      {books.slice(0, MAX_BADGES).map(book =>
        book.cover ? (
          <Image
            key={book.id}
            testID="reader-badge"
            source={{ uri: book.cover }}
            style={styles.badge}
          />
        ) : (
          <View
            key={book.id}
            testID="reader-badge"
            style={[
              styles.badge,
              styles.cloth,
              { backgroundColor: bindings[book.binding].light },
            ]}
          >
            <Text style={styles.letter}>{[...book.title.trim()][0] ?? ''}</Text>
          </View>
        ),
      )}
      {more > 0 && <Text style={styles.more}>{`+${more}`}</Text>}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  badge: { width: WIDTH, height: HEIGHT, borderRadius: radius.xs },
  cloth: { alignItems: 'center', justifyContent: 'center' },
  letter: { ...type.coverTitle, color: colors.onBinding },
  more: { ...type.caption, ...tabular, color: colors.faded },
}));
