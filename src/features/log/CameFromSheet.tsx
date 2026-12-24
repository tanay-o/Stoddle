// SPDX-License-Identifier: AGPL-3.0-or-later
/** Where your copy came from (1.2, F27): a short note in a centred box, as Edit quote is. */
import React, { useEffect, useState } from 'react';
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

import { MAX_CAME_FROM } from '../../domain/bookCopy';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, radius, spacing } from '../../ui/theme';

export function CameFromSheet({
  visible,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  /** The note as it is now; empty for a new one. */
  initial: string;
  onClose: () => void;
  /** Saved empty, the note is taken off. */
  onSave: (text: string) => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState(initial);
  useEffect(() => {
    if (visible) setText(initial);
    // As it opens, not while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Modal
      visible={visible}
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
            Where it came from
          </Text>
          <ScrollView style={styles.fields} keyboardShouldPersistTaps="handled">
            <Group footer="Only on this phone. It never goes to anyone.">
              <TextRow
                label="Note"
                value={text}
                onChangeText={setText}
                placeholder="A gift, a shop, a friend"
                maxLength={MAX_CAME_FROM}
                multiline
              />
            </Group>
          </ScrollView>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Cancel" variant="plain" onPress={onClose} />
            </View>
            <View style={styles.flex}>
              <Button title="Save" onPress={() => onSave(text)} />
            </View>
          </View>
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
  title: { ...type.title3, color: colors.ink, textAlign: 'center' },
  fields: { flexGrow: 0, flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
