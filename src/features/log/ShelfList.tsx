// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Library books to choose one from, with a search by title or author. Lending (`loans/PickBook`)
 * and a circle's book (`circle/PickShelfBookScreen`) use it, each with its own rules for the rows.
 */
import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { bindingForTitle } from '../../domain/bindings';
import type { LibraryBook } from '../../domain/library';
import { useLibrary } from '../../stores/library';
import { useDialInset } from '../../ui/dialInset';
import { Group, Row } from '../../ui/Group';
import { useMistScroll } from '../../ui/mistScroll';
import { insets, makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { MyCover } from '../MyCover';

export interface ShelfRow {
  book: LibraryBook;
  subtitle: string;
  /** Can't be chosen as it is, so it is faded. */
  greyed?: boolean;
  /** Left out, a tap does nothing. */
  onPress?: () => void;
}

const matches = (query: string, ...fields: string[]) => {
  const q = query.trim().toLocaleLowerCase();
  return q === '' || fields.some(f => f.toLocaleLowerCase().includes(q));
};

export function ShelfList({
  rows,
  emptyText,
  children,
}: {
  rows: ShelfRow[];
  /** Said when there are no books at all. */
  emptyText: string;
  /** Under the list. */
  children?: ReactNode;
}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const colors = useColors();
  const covers = useLibrary(s => s.covers);
  const [query, setQuery] = useState('');
  const shown = rows.filter(r => matches(query, r.book.title, r.book.author));

  return (
    <ScrollView
      {...mistScroll}
      contentInsetAdjustmentBehavior="automatic"
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search by title or author"
        placeholderTextColor={colors.faint}
        selectionColor={colors.buckram}
        accessibilityLabel="Search your books"
        clearButtonMode="while-editing"
        autoCorrect={false}
        style={styles.search}
      />
      <Group
        inset={insets.cover}
        footer={
          rows.length === 0
            ? emptyText
            : shown.length === 0
            ? 'No book here matches.'
            : undefined
        }
      >
        {shown.map(({ book, subtitle, greyed, onPress }) => (
          <View key={book.id} style={greyed ? styles.grey : undefined}>
            <Row
              title={book.title}
              serif
              subtitle={subtitle}
              left={
                <MyCover
                  bookId={book.id}
                  binding={book.binding ?? bindingForTitle(book.title)}
                  image={covers[book.id]}
                />
              }
              chevron={!!onPress}
              onPress={onPress}
              accessibilityLabel={`${book.title}, ${subtitle}`}
            />
          </View>
        ))}
      </Group>
      {children}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  grey: { opacity: 0.5 },
  search: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
}));
