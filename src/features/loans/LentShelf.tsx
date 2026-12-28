// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Lent shelf (2026-12-02): the books you have lent out, at the very bottom of Log, with the
 * same sideways shelf as the other piles. A book moves here from its own shelf once the friend has
 * accepted it, and goes back there when it is home (an offer alone moves nothing); the caption says
 * who has it. Tapping a cover opens the loan only (to whom,
 * since when, Return by, the progress seen, and what you can do next), not the book. Hidden when
 * nothing is lent. Books you borrow are on the shelf above it (`BorrowedShelf`).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import type { Rect } from '../../domain/coverFlight';
import { lentOut, lentShelfCaption } from '../../domain/loans';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { GrowSheet } from '../../ui/GrowSheet';
import { makeStyles, spacing } from '../../ui/theme';
import { BookShelf } from '../log/BookShelf';
import { LENT_TITLE } from '../log/piles';
import { ShelfHeading } from '../log/ShelfHeading';
import { LoanCard } from './LoanViews';
import { showCameBack } from './WhatCameBack';
import { showTransfer } from '../../stores/transferPage';
import { useBookMenu } from '../../stores/bookMenu';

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
  /** A book just back: what came with it opens once the sheet has gone. */
  const [back, setBack] = useState<string | null>(null);
  /** The waiting screen lies over the tabs, so the sheet goes first. */
  const [across, setAcross] = useState<string | null>(null);
  const loan = open ? loans.find(l => l.id === open.id) ?? null : null;
  const stillLent = loan !== null && lent.some(x => x.loan.id === loan.id);

  // Returned or withdrawn from inside the sheet: the book leaves the shelf, so the sheet closes.
  useEffect(() => {
    if (shown && !stillLent) setShown(false);
  }, [shown, stillLent]);

  useEffect(() => {
    if (!back || open) return;
    setBack(null);
    showCameBack(back);
  }, [back, open]);

  useEffect(() => {
    if (!across || open) return;
    setAcross(null);
    showTransfer(across);
  }, [across, open]);

  if (shelf.length === 0 && !open) return null;

  const captionOf = (id: string) => {
    const x = lent.find(l => l.book.id === id);
    return x ? lentShelfCaption(x.loan) : null;
  };

  return (
    <>
      {shelf.length > 0 ? (
        <View style={styles.band}>
          <ShelfHeading shelf="lent" title={LENT_TITLE} count={shelf.length} />
          <BookShelf
            label={LENT_TITLE}
            covers={covers}
            books={shelf}
            smallCaption
            caption={item => [item.title, captionOf(item.id)]}
            coverLabel={item => `${item.title}, ${captionOf(item.id) ?? ''}`}
            onHold={useBookMenu.getState().show}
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
        {loan ? (
          <LoanCard
            loan={loan}
            since
            onBack={setBack}
            onTransfer={id => {
              setAcross(id);
              setShown(false);
            }}
          />
        ) : null}
      </GrowSheet>
    </>
  );
}

const useStyles = makeStyles(() => ({
  band: { gap: spacing.xs, marginHorizontal: -spacing.md },
}));
