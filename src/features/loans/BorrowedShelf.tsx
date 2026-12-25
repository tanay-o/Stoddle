// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Borrowed shelf (1.2, user-approved pictures 2026-12-25): the books friends have lent you
 * through Stoddle, just above Lent, each with who it is from. A borrowed book stays on its own shelf
 * too, and leaves this one when it is back. Tapping a cover opens the book, as on any shelf. Hidden
 * when nothing is borrowed.
 */
import React, { useMemo } from 'react';
import { View } from 'react-native';

import type { BookTab } from '../../domain/bookTabs';
import type { Rect } from '../../domain/coverFlight';
import { borrowedNow, borrowedShelfCaption } from '../../domain/loans';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { makeStyles, spacing } from '../../ui/theme';
import { BookShelf } from '../log/BookShelf';
import { ShelfHeading } from '../log/ShelfHeading';

export const BORROWED_TITLE = 'Borrowed';

export function BorrowedShelf({
  tabs,
  onOpen,
  onHold,
}: {
  tabs: Record<string, readonly BookTab[]>;
  onOpen: (id: string, from: Rect | null) => void;
  onHold: (id: string) => void;
}) {
  const styles = useStyles();
  const books = useLibrary(s => s.books);
  const covers = useLibrary(s => s.covers);
  const loans = useLoans(s => s.loans);
  const shelf = useMemo(
    () =>
      borrowedNow(loans, books).map(({ book, loan }) => ({
        ...book,
        from: borrowedShelfCaption(loan),
      })),
    [loans, books],
  );
  if (shelf.length === 0) return null;
  return (
    <View style={styles.band}>
      <ShelfHeading
        shelf="borrowed"
        title={BORROWED_TITLE}
        count={shelf.length}
      />
      <BookShelf
        tabs={tabs}
        label={BORROWED_TITLE}
        covers={covers}
        books={shelf}
        smallCaption
        caption={item => [item.title, item.from]}
        coverLabel={item => `${item.title}, ${item.from}`}
        onOpen={onOpen}
        onHold={onHold}
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  band: { gap: spacing.xs, marginHorizontal: -spacing.md },
}));
