// SPDX-License-Identifier: AGPL-3.0-or-later
/** A quote to type or change, in a centred box (1.1; a new one is a draft until it is done, 1.2). */
import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { ReactNode } from 'react';

import type { QuoteInput } from '../../domain/quotes';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { PageText } from '../scan/PageText';

const digits = (value: string) => value.replace(/[^0-9]/g, '');

export function QuoteEditor({
  title,
  quote,
  footer = 'Quotes stay on this phone, with this book.',
  leave,
  done,
  onDone,
  onLeave,
  onAway,
  onDelete,
}: {
  title: string;
  quote: QuoteInput;
  footer?: string;
  /** The buttons. `leave` is also what a tap outside the box, or Back, does. */
  leave: string;
  done: { title: string; icon?: ReactNode };
  /** Answers with what is wrong, or null once it is saved. */
  onDone: (typed: QuoteInput) => Promise<string | null>;
  onLeave: (typed: QuoteInput) => void;
  /** The app is put away with the box open. */
  onAway?: (typed: QuoteInput) => void;
  onDelete?: () => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState(quote.text);
  const [page, setPage] = useState(quote.page === null ? '' : `${quote.page}`);
  const [error, setError] = useState<string | null>(null);
  const typed = { text, page: page === '' ? null : Number(page) };
  const away = useRef(() => {});
  away.current = () => onAway?.(typed);
  useEffect(() => {
    const state = AppState.addEventListener('change', next => {
      if (next !== 'active') away.current();
    });
    return () => state.remove();
  }, []);

  async function save() {
    try {
      setError(await onDone(typed));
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
      onRequestClose={() => onLeave(typed)}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={() => onLeave(typed)}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centre}
        pointerEvents="box-none"
      >
        <View style={styles.box} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            {title}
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
              footer={error ?? footer}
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
              <Button
                title={leave}
                variant="plain"
                onPress={() => onLeave(typed)}
              />
            </View>
            <View style={styles.flex}>
              <Button title={done.title} icon={done.icon} onPress={save} />
            </View>
          </View>
          {onDelete ? (
            <Button title="Delete quote" variant="plain" onPress={onDelete} />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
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
