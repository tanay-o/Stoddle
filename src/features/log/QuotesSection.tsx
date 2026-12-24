// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's quotes (1.1), in the book view and on Log reading. A quote saved with a session opens
 * that session; one kept on its own, such as from a scanned page, opens here to change or delete,
 * with Undo for a few seconds.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { BookQuote, QuoteError } from '../../domain/quotes';
import type { SavedLine } from '../../domain/sessionNotes';
import { useQuotes } from '../../stores/quotes';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';
import { PageText } from '../scan/PageText';
import { ScanPageRow } from '../scan/usePageScanner';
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

const digits = (value: string) => value.replace(/[^0-9]/g, '');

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
          quote={open}
          totalPages={totalPages}
          onClose={() => setOpen(null)}
          onDelete={() => remove(open)}
        />
      ) : null}
    </View>
  );
}

function QuoteEditor({
  quote,
  totalPages,
  onClose,
  onDelete,
}: {
  quote: BookQuote;
  totalPages: number;
  onClose: () => void;
  onDelete: () => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState(quote.text);
  const [page, setPage] = useState(quote.page === null ? '' : `${quote.page}`);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    try {
      const problem = await useQuotes
        .getState()
        .edit(
          quote.id,
          { text, page: page === '' ? null : Number(page) },
          totalPages,
        );
      if (problem) setError(quoteErrorText(problem, totalPages));
      else onClose();
    } catch (e) {
      console.warn('[quotes]', e);
      setError("The quote didn't save. Try again.");
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={onClose}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centre}
        pointerEvents="box-none"
      >
        <View style={styles.box} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            Edit quote
          </Text>
          <ScrollView
            style={styles.fields}
            contentContainerStyle={styles.fieldsContent}
            keyboardShouldPersistTaps="handled"
          >
            <PageText
              label="Quote"
              value={text}
              onChangeText={value => {
                setError(null);
                setText(value);
              }}
            />
            <Group
              footer={error ?? 'Quotes stay on this phone, with this book.'}
              footerTone={error ? 'danger' : 'muted'}
            >
              <TextRow
                label="Page"
                value={page}
                onChangeText={value => {
                  setError(null);
                  setPage(digits(value));
                }}
                keyboardType="number-pad"
                placeholder="Optional"
              />
            </Group>
          </ScrollView>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Cancel" variant="plain" onPress={onClose} />
            </View>
            <View style={styles.flex}>
              <Button title="Save" onPress={save} />
            </View>
          </View>
          <Button title="Delete quote" variant="plain" onPress={onDelete} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  centre: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  box: {
    flexShrink: 1,
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  fields: { flexGrow: 0, flexShrink: 1 },
  fieldsContent: { gap: spacing.md },
  title: { ...type.title3, color: colors.ink },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
