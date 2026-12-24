// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Lend: pick from the books you own (2026-12-02). Books that can be lent now come first. One
 * already out on loan, or owned but missing its ISBN or page count, is greyed with the reason; the
 * second asks to scan the copy. The last row opens the scanner for a book that isn't here.
 */
import React, { useMemo } from 'react';

import { lendableBooks } from '../../domain/loans';
import type { LendableBook } from '../../domain/loans';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { Group, Row } from '../../ui/Group';
import { ShelfList } from '../log/ShelfList';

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
  const books = useLibrary(s => s.books);
  const loans = useLoans(s => s.loans);
  const all = useMemo(() => lendableBooks(books, loans), [books, loans]);

  return (
    <ShelfList
      rows={all.map(r => ({
        book: r.book,
        subtitle: subtitleOf(r),
        greyed: r.state !== 'ready',
        onPress:
          r.state === 'ready'
            ? () => onPick(r.book.id)
            : r.state === 'needsScan'
            ? onScan
            : undefined,
      }))}
      emptyText="None of your books are marked as owned yet. Scan one to lend it."
    >
      <Group>
        <Row
          key="scan"
          title="Not here? Scan the book"
          tone="accent"
          chevron
          onPress={onScan}
        />
      </Group>
    </ShelfList>
  );
}
