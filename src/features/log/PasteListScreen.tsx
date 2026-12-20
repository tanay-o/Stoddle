// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Paste a list (1.1): a box for titles or ISBNs, one per line, and Find books. The list of what was
 * found opens over it (`PastedBooksScreen`), so going back keeps the text.
 */
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { bookLookup } from '../../data/bookLookup';
import type { PasteError } from '../../domain/pastedList';
import { usePastedList } from '../../stores/pastedList';
import { Button } from '../../ui/Button';
import { useDialInset } from '../../ui/dialInset';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import {
  confirmLookup,
  pastedConsent,
  useLookupConsent,
} from '../lookupConsent';

const ERRORS: Record<PasteError, string> = {
  EMPTY: 'Type or paste at least one title or ISBN.',
  STODDLE_EXPORT:
    'This is a Stoddle export. Save it as a file, then use Choose files.',
};

export function PasteListScreen({ onFound }: { onFound: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const dialPad = useDialInset();
  const consent = useLookupConsent();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function find() {
    const list = usePastedList.getState();
    const problem = list.read(text);
    setError(problem && ERRORS[problem]);
    if (problem) return;
    setBusy(true);
    try {
      const waiting = usePastedList
        .getState()
        .books.filter(book => book.state === 'waiting').length;
      // Checking sends nothing; the list says why when the books stay as typed.
      const online = await bookLookup()
        .online()
        .catch(() => false);
      const look =
        waiting > 0 &&
        online &&
        (await confirmLookup(consent, pastedConsent(waiting)));
      if (look) list.find().catch(failure => console.warn('[paste]', failure));
      else list.skip();
      onFound();
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAwareScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      // Room for Find books over the keyboard.
      bottomOffset={BUTTON_ROOM}
    >
      <View style={styles.field}>
        <Text style={styles.label}>One book per line</Text>
        <TextInput
          style={styles.box}
          value={text}
          onChangeText={value => {
            setText(value);
            setError(null);
          }}
          multiline
          scrollEnabled={false}
          autoCorrect={false}
          autoCapitalize="sentences"
          textAlignVertical="top"
          accessibilityLabel="Your books, one per line"
          placeholder={'Piranesi by Susanna Clarke\nMiddlemarch\n9780141439518'}
          placeholderTextColor={colors.faint}
        />
        <Text style={[styles.label, error !== null && styles.error]}>
          {error ?? 'A title, “Title by Author”, or an ISBN.'}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button title="Find books" busy={busy} onPress={find} />
        <Text style={[styles.label, styles.centred]}>
          {consent.choice === 'never'
            ? 'Internet lookups are off, so your books stay as you type them. You then choose a shelf for each.'
            : 'Stoddle looks each one up on Open Library, then you choose its shelf.'}
        </Text>
      </View>
    </KeyboardAwareScrollView>
  );
}

const BUTTON_ROOM = 140;
const BOX_HEIGHT = 236;

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg },
  field: { gap: 6 },
  label: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  error: { color: colors.danger },
  centred: { textAlign: 'center' },
  box: {
    ...type.bodySerif,
    color: colors.ink,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    minHeight: BOX_HEIGHT,
    padding: spacing.md,
  },
  actions: { gap: spacing.row },
}));
