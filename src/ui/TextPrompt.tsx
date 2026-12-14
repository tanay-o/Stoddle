// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Asks for one value in a small centred box over a dim backdrop: a heading, a line of explanation,
 * one field, Cancel and the action. `parse` turns the text into the value, or null when it won't
 * do, and then `invalid` shows under the field. `NumberPrompt` and the list-name prompt use it.
 */
import React, { useEffect, useState } from 'react';
import type { KeyboardTypeOptions } from 'react-native';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from './Button';
import { TextRow } from './FormRows';
import { Group } from './Group';
import { makeStyles, radius, spacing } from './theme';

export function TextPrompt<T>({
  visible,
  heading,
  message,
  label,
  action,
  invalid,
  initial,
  parse,
  keyboardType,
  clear,
  onCancel,
  onSave,
}: {
  visible: boolean;
  heading: string;
  message: string;
  /** The field's label. */
  label: string;
  /** The save button's title. */
  action: string;
  /** Shown when `parse` refuses the text. */
  invalid: string;
  /** The field's text when it opens. */
  initial?: string;
  parse: (text: string) => T | null;
  keyboardType?: KeyboardTypeOptions;
  /** A plain button that clears the value, such as Remove goal. */
  clear?: { title: string; onPress: () => Promise<void> };
  onCancel: () => void;
  onSave: (value: T) => Promise<void>;
}) {
  const styles = useStyles();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setText(initial ?? '');
      setError(null);
    }
  }, [visible, initial]);

  async function save() {
    const value = parse(text);
    if (value === null) {
      setError(invalid);
      return;
    }
    setSaving(true);
    try {
      await onSave(value);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Close"
        style={styles.backdrop}
        onPress={onCancel}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.centre}
        pointerEvents="box-none"
      >
        <View style={styles.box} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            {heading}
          </Text>
          <Text style={styles.text}>{message}</Text>
          <Group footer={error} footerTone="danger">
            <TextRow
              label={label}
              value={text}
              onChangeText={setText}
              keyboardType={keyboardType}
              autoFocus
              onSubmitEditing={save}
            />
          </Group>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Cancel" variant="plain" onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button title={action} busy={saving} onPress={save} />
            </View>
          </View>
          {clear && (
            <Button
              title={clear.title}
              variant="plain"
              onPress={() => {
                clear.onPress().catch(() => {});
              }}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  centre: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  box: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  title: { ...type.title3, color: colors.ink },
  text: { ...type.subhead, color: colors.faded },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
