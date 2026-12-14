// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lend: pick from the books you own (2026-12-02). Books that can be lent now come first. One
 * already out on loan, or owned but missing its ISBN or page count, is greyed with the reason; the
 * second asks to scan the copy. The last row opens the scanner for a book that isn't here.
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { bindingForTitle } from '../../domain/bindings';
import { lendableBooks } from '../../domain/loans';
import type { LendableBook } from '../../domain/loans';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { useDialInset } from '../../ui/dialInset';
import { useMistScroll } from '../../ui/mistScroll';
import { Group, Row } from '../../ui/Group';
import { BookCover } from '../../ui/BookCover';
import { insets, makeStyles, radius, spacing, useColors } from '../../ui/theme';

const matches = (query: string, ...fields: string[]) => {
  const q = query.trim().toLocaleLowerCase();
  return q === '' || fields.some(f => f.toLocaleLowerCase().includes(q));
};

const subtitleOf = ({ book, state, lentTo }: LendableBook) =>
  state === 'lent'
    ? `Lent to ${lentTo}`
    : state === 'needsScan'
    ? 'Scan this book to lend it'
    : book.author;

export function PickBook({
  onPick,
  onScan,
}: {
  onPick: (bookId: string) => void;
  onScan: () => void;
}) {
  const styles = useStyles();
  const dialPad = useDialInset();
  const mistScroll = useMistScroll();
  const colors = useColors();
  const books = useLibrary(s => s.books);
  const covers = useLibrary(s => s.covers);
  const loans = useLoans(s => s.loans);
  const [query, setQuery] = useState('');
  const all = useMemo(() => lendableBooks(books, loans), [books, loans]);
  const shown = all.filter(r => matches(query, r.book.title, r.book.author));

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
          all.length === 0
            ? 'You have no owned books yet. Scan one to lend it.'
            : shown.length === 0
            ? 'No book here matches.'
            : undefined
        }
      >
        {shown.map(r => (
          <View
            key={r.book.id}
            style={r.state === 'ready' ? undefined : styles.grey}
          >
            <Row
              title={r.book.title}
              serif
              subtitle={subtitleOf(r)}
              left={
                <BookCover
                  binding={r.book.binding ?? bindingForTitle(r.book.title)}
                  image={covers[r.book.id]}
                />
              }
              chevron={r.state !== 'lent'}
              onPress={
                r.state === 'ready'
                  ? () => onPick(r.book.id)
                  : r.state === 'needsScan'
                  ? onScan
                  : undefined
              }
              accessibilityLabel={`${r.book.title}, ${subtitleOf(r)}`}
            />
          </View>
        ))}
      </Group>
      <Group>
        <Row
          key="scan"
          title="Not here? Scan the book"
          tone="accent"
          chevron
          onPress={onScan}
        />
      </Group>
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
