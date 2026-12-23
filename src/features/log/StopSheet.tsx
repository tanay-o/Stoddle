// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Why you stopped a book, asked when it goes to Didn't finish: a quick pick or your own words,
 * optional. It starts from the book's current reason, so Skip never loses it.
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

import { DNF_REASONS } from '../../domain/library';
import { Button } from '../../ui/Button';
import { Chips } from '../../ui/Chips';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, radius, spacing } from '../../ui/theme';

type QuickPick = (typeof DNF_REASONS)[number];

const OPTIONS = DNF_REASONS.map(reason => ({ value: reason, label: reason }));

export function StopSheet({
  visible,
  title,
  page,
  initial,
  onCancel,
  onSave,
}: {
  visible: boolean;
  /** The book's title. */
  title: string;
  /** The page it stops at, or null when it is already stopped. */
  page: number | null;
  initial: string | null;
  onCancel: () => void;
  /** Skip saves `initial` unchanged. */
  onSave: (reason: string | null) => Promise<void>;
}) {
  const styles = useStyles();
  const [reason, setReason] = useState(initial ?? '');
  const [saving, setSaving] = useState<'skip' | 'save' | null>(null);

  useEffect(() => {
    if (visible) setReason(initial ?? '');
  }, [visible, initial]);

  async function save(value: string | null, which: 'skip' | 'save') {
    setSaving(which);
    try {
      await onSave(value);
    } finally {
      setSaving(null);
    }
  }

  const picked =
    DNF_REASONS.find((r): r is QuickPick => r === reason.trim()) ?? null;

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
          <Text style={styles.heading} accessibilityRole="header">
            What made you stop?
          </Text>
          <Text style={styles.title}>
            {page === null ? title : `${title}, at page ${page}`}
          </Text>
          <Group>
            <Chips
              options={OPTIONS}
              value={picked}
              onChange={value => setReason(value ?? '')}
              accessibilityLabel="Quick picks"
            />
            <TextRow
              label="Reason"
              value={reason}
              onChangeText={setReason}
              placeholder="Optional"
              multiline
            />
          </Group>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button
                title="Skip"
                variant="plain"
                busy={saving === 'skip'}
                onPress={() => save(initial, 'skip')}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title="Save"
                busy={saving === 'save'}
                onPress={() =>
                  save(reason.trim() === '' ? null : reason.trim(), 'save')
                }
              />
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
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  heading: { ...type.title3, color: colors.ink, textAlign: 'center' },
  title: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
