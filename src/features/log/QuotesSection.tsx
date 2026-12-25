// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's quotes (1.1), in the book view and on Log reading. A quote saved with a session opens
 * that session; one kept on its own, such as from a scanned page, opens here to change or delete,
 * with Undo for a few seconds.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { BookQuote, QuoteError } from '../../domain/quotes';
import type { SavedLine } from '../../domain/sessionNotes';
import { useQuotes } from '../../stores/quotes';
import { Group, Row } from '../../ui/Group';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { ScanPageRow } from '../scan/usePageScanner';
import { QuoteEditor } from './QuoteEditor';
import { SavedLines } from './SavedLines';
import { UNDO_MS } from './WordsSection';

export function quoteErrorText(error: QuoteError, totalPages: number): string {
  switch (error) {
    case 'QUOTE_REQUIRED':
      return 'Type the quote first.';
    case 'QUOTE_TOO_LONG':
      return 'That quote is too long for one. Save it in parts.';
    case 'PAGE_OUT_OF_RANGE':
      return totalPages > 0
        ? `The page needs to be from 1 to ${totalPages}.`
        : 'The page needs to be 1 or more.';
  }
}

export function QuotesSection({
  lines,
  totalPages,
  header,
  empty,
  onOpenSession,
  onScan,
}: {
  /** `savedQuotes`. */
  lines: SavedLine[];
  totalPages: number;
  header?: string;
  /** Said when there are none. */
  empty: string;
  /** Without it, a session's quote can't be opened, as on Log reading. */
  onOpenSession?: (sessionId: string) => void;
  /** Opens the page scanner, to keep a quote from a page. */
  onScan?: () => void;
}) {
  const styles = useStyles();
  const [open, setOpen] = useState<BookQuote | null>(null);
  const [removed, setRemoved] = useState<BookQuote | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  function remove(quote: BookQuote) {
    setOpen(null);
    useQuotes
      .getState()
      .remove(quote.id)
      .then(() => {
        setRemoved(quote);
        if (undoTimer.current) clearTimeout(undoTimer.current);
        undoTimer.current = setTimeout(() => setRemoved(null), UNDO_MS);
      })
      .catch(error => console.warn('[quotes]', error));
  }

  return (
    <View style={styles.section}>
      {onScan ? (
        <Group>
          <ScanPageRow onPress={onScan} />
        </Group>
      ) : null}
      <SavedLines
        header={header}
        lines={lines}
        noun="quotes"
        empty={empty}
        onOpen={onOpenSession}
        onOpenQuote={id =>
          setOpen(useQuotes.getState().quotes.find(q => q.id === id) ?? null)
        }
      />
      {removed ? (
        <Group>
          <Row
            title="Quote deleted"
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Undo deleting the quote"
                hitSlop={12}
                style={styles.undo}
                onPress={() => {
                  useQuotes
                    .getState()
                    .restore(removed)
                    .catch(error => console.warn('[quotes]', error));
                  setRemoved(null);
                }}
              >
                <Text style={styles.undoText}>Undo</Text>
              </Pressable>
            }
          />
        </Group>
      ) : null}
      {open ? (
        <QuoteEditor
          key={open.id}
          title="Edit quote"
          quote={open}
          leave="Cancel"
          done={{ title: 'Save' }}
          onLeave={() => setOpen(null)}
          onDone={async typed => {
            const problem = await useQuotes
              .getState()
              .edit(open.id, typed, totalPages);
            if (problem) return quoteErrorText(problem, totalPages);
            setOpen(null);
            return null;
          }}
          onDelete={() => remove(open)}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  section: { gap: spacing.sm },
  undo: {
    minHeight: sizes.minTap,
    minWidth: sizes.minTap,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  undoText: { ...type.headline, color: colors.buckram },
}));
