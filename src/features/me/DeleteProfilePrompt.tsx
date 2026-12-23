// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Deleting a profile is hard to do by accident: type its name, then hold for three seconds while a
 * red bar fills with haptic ticks. Letting go early drains the bar and nothing is deleted.
 */
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { HoldToConfirm } from '../../ui/HoldToConfirm';
import { makeStyles, radius, spacing } from '../../ui/theme';

export const DELETE_HOLD_MS = 3000;
const DELETE_TICKS = 12;

/** Whether what was typed is the profile's name (spaces at the ends don't count). */
export function namesMatch(typed: string, label: string): boolean {
  return typed.trim() === label.trim();
}

export function DeleteProfilePrompt({
  visible,
  label,
  message,
  onCancel,
  onDelete,
}: {
  visible: boolean;
  label: string;
  message: string;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState('');
  const ready = namesMatch(text, label);

  useEffect(() => {
    if (visible) setText('');
  }, [visible]);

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
            {`Delete ${label}?`}
          </Text>
          <Text style={styles.text}>{message}</Text>
          <Group footer={`Type ${label}, then hold Delete.`}>
            <TextRow
              label="Name"
              value={text}
              onChangeText={setText}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Group>
          <HoldToConfirm
            label="Hold to delete"
            holdMs={DELETE_HOLD_MS}
            ticks={DELETE_TICKS}
            danger
            disabled={!ready}
            onConfirm={onDelete}
          />
          <Button title="Cancel" variant="plain" onPress={onCancel} />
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
}));
