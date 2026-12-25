// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Quotes still being typed (1.2, user-approved pictures 2026-12-25), over a copy's list of quotes.
 * What is typed is kept as a draft, never lent or shared, until its tick puts it in the book.
 */
import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { BookQuote, QuoteInput } from '../../domain/quotes';
import { inQuotes } from '../../domain/quotes';
import { useBookPicks } from '../../stores/bookPicks';
import { useDraftQuotes, useQuotes } from '../../stores/quotes';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';
import { QuoteEditor } from './QuoteEditor';
import { quoteErrorText } from './QuotesSection';

/** Finishes a draft and makes it a page of the copy. Answers with what is wrong, or null. */
async function putInBook(
  bookId: string,
  id: string,
  totalPages: number,
): Promise<string | null> {
  const problem = await useQuotes.getState().finish(id, totalPages);
  if (problem) return quoteErrorText(problem, totalPages);
  await useBookPicks.getState().pick(bookId, { kind: 'quote', ref: id }, true);
  haptics.logged();
  return null;
}

export function DraftQuotes({
  bookId,
  totalPages,
  adding,
  onClose,
}: {
  bookId: string;
  totalPages: number;
  /** A new one is being typed. */
  adding: boolean;
  onClose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const drafts = useDraftQuotes(bookId);
  const [open, setOpen] = useState<BookQuote | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);

  return (
    <>
      {drafts.length > 0 ? (
        <Group
          header="Drafts"
          footer={
            wrong ??
            'Drafts are never lent or shared. Tap the tick when one is done.'
          }
          footerTone={wrong ? 'danger' : 'muted'}
        >
          {drafts.map(draft => (
            <View key={draft.id} style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit draft, ${inQuotes(draft.text)}`}
                onPress={() => setOpen(draft)}
                style={styles.words}
              >
                <Text style={styles.title} numberOfLines={2}>
                  {inQuotes(draft.text)}
                </Text>
                <Text style={styles.sub}>
                  {draft.page === null ? 'No page yet' : `Page ${draft.page}`}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Put in the book, ${inQuotes(draft.text)}`}
                hitSlop={spacing.sm}
                onPress={() => {
                  putInBook(bookId, draft.id, totalPages)
                    .then(setWrong)
                    .catch(error => {
                      console.warn('[quotes]', error);
                      setWrong("The quote didn't save. Try again.");
                    });
                }}
                style={styles.tick}
              >
                <CheckIcon color={colors.onAccent} size={18} />
              </Pressable>
            </View>
          ))}
        </Group>
      ) : null}
      {open || adding ? (
        <DraftEditor
          key={open?.id ?? 'new'}
          bookId={bookId}
          draft={open}
          totalPages={totalPages}
          onClose={() => {
            setOpen(null);
            setWrong(null);
            onClose();
          }}
        />
      ) : null}
    </>
  );
}

function DraftEditor({
  bookId,
  draft,
  totalPages,
  onClose,
}: {
  bookId: string;
  /** Null for a new one, which gets its id the first time it is kept. */
  draft: BookQuote | null;
  totalPages: number;
  onClose: () => void;
}) {
  const colors = useColors();
  const id = useRef(draft?.id ?? null);
  // One write after the other, so a new draft is never kept twice.
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const keep = (typed: QuoteInput) => {
    const next = last.current
      .catch(() => {})
      .then(async () => {
        id.current = await useQuotes
          .getState()
          .keepDraft(bookId, id.current, typed);
      });
    last.current = next;
    return next;
  };
  const warn = (error: unknown) => console.warn('[quotes]', error);
  return (
    <QuoteEditor
      title={draft ? 'Draft quote' : 'New quote'}
      quote={draft ?? { text: '', page: null }}
      footer="Until you put it in the book it stays a draft, only on this phone."
      leave="Later"
      done={{
        title: 'Put in the book',
        icon: <CheckIcon color={colors.onAccent} size={18} />,
      }}
      onAway={typed => {
        keep(typed).catch(warn);
      }}
      onLeave={typed => {
        keep(typed).catch(warn);
        onClose();
      }}
      onDone={async typed => {
        await keep(typed);
        if (!id.current) return quoteErrorText('QUOTE_REQUIRED', totalPages);
        const problem = await putInBook(bookId, id.current, totalPages);
        if (!problem) onClose();
        return problem;
      }}
      onDelete={
        draft
          ? () => {
              useQuotes.getState().remove(draft.id).catch(warn);
              onClose();
            }
          : undefined
      }
    />
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
  },
  words: { flex: 1, gap: 2, paddingVertical: spacing.row },
  title: { ...type.body, color: colors.ink },
  sub: { ...type.footnote, color: colors.faded },
  tick: {
    width: 32,
    height: 32,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckram,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
