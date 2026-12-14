// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Lent shelf (2026-12-02): the books you have lent out, at the very bottom of Log, with the
 * same sideways shelf as the other piles. Each book stays in its own pile and shows here too only
 * once the friend has accepted it, until it is back (an offer alone keeps it off); the caption says
 * who has it. Tapping a cover opens the loan only (to whom,
 * since when, Return by, the progress seen, and what you can do next), not the book. Hidden when
 * nothing is lent. Borrowed books get no shelf.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import type { Rect } from '../../domain/coverFlight';
import { lentOut, lentShelfCaption } from '../../domain/loans';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { GrowSheet } from '../../ui/GrowSheet';
import { makeStyles, spacing } from '../../ui/theme';
import { BookShelf } from '../log/BookShelf';
import { LoanCard } from './LoanViews';

export const LENT_TITLE = 'Lent';

export function LentShelf() {
  const styles = useStyles();
  const books = useLibrary(s => s.books);
  const covers = useLibrary(s => s.covers);
  const loans = useLoans(s => s.loans);
  const lent = useMemo(() => lentOut(loans, books), [loans, books]);
  const shelf = useMemo(
    () => lent.map(({ book, loan }) => ({ ...book, loanId: loan.id })),
    [lent],
  );
  const [open, setOpen] = useState<{ id: string; from: Rect | null } | null>(
    null,
  );
  const [shown, setShown] = useState(false);
  const loan = open ? loans.find(l => l.id === open.id) ?? null : null;
  const stillLent = loan !== null && lent.some(x => x.loan.id === loan.id);

  // Returned or withdrawn from inside the sheet: the book leaves the shelf, so the sheet closes.
  useEffect(() => {
    if (shown && !stillLent) setShown(false);
  }, [shown, stillLent]);

  if (shelf.length === 0 && !open) return null;

  const captionOf = (id: string) => {
    const x = lent.find(l => l.book.id === id);
    return x ? lentShelfCaption(x.loan) : null;
  };

  return (
    <>
      {shelf.length > 0 ? (
        <View style={styles.band}>
          <Text style={styles.header} accessibilityRole="header">
            {`${LENT_TITLE} · ${shelf.length}`}
          </Text>
          <BookShelf
            label={LENT_TITLE}
            covers={covers}
            books={shelf}
            caption={item => [item.title, captionOf(item.id)]}
            coverLabel={item => `${item.title}, ${captionOf(item.id) ?? ''}`}
            onOpen={(id, from) => {
              const x = lent.find(l => l.book.id === id);
              if (!x) return;
              setOpen({ id: x.loan.id, from });
              setShown(true);
            }}
          />
        </View>
      ) : null}
      <GrowSheet
        visible={shown}
        from={open?.from ?? null}
        title={loan?.edition.title ?? LENT_TITLE}
        onClose={() => setShown(false)}
        onClosed={() => setOpen(null)}
      >
        {loan ? <LoanCard loan={loan} since /> : null}
      </GrowSheet>
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  band: { gap: 6, marginHorizontal: -spacing.md },
  header: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
}));
