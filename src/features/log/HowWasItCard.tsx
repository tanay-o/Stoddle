// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * "How was it?" (1.0.0): after Done on Log reading, a short card asks how the session felt and
 * where you stopped. Both are optional. The session is already saved, so Skip, swiping it away or
 * Android's back leave it as it is; Save adds the answers to its notes, keeping its quote and
 * thought. A cover unlock the save earned opens once the card closes.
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

import {
  FEELINGS,
  FEELING_LABELS,
  withHowItWent,
} from '../../domain/sessionNotes';
import type { Feeling } from '../../domain/sessionNotes';
import { useHowWasIt } from '../../stores/howWasIt';
import { useLog } from '../../stores/log';
import { Button } from '../../ui/Button';
import { Chips } from '../../ui/Chips';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { goTo } from '../navigationRef';

const FEELING_OPTIONS = FEELINGS.map(value => ({
  value,
  label: FEELING_LABELS[value],
}));

export function HowWasItCard() {
  const styles = useStyles();
  const request = useHowWasIt(state => state.request);
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [chapter, setChapter] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!request) return;
    setFeeling(request.notes.feeling);
    setChapter(request.notes.chapter ?? '');
  }, [request]);

  function close() {
    const asked = useHowWasIt.getState().request;
    useHowWasIt.getState().done();
    if (asked?.unlock) goTo('Log', 'Book', { id: asked.bookId, unlock: true });
  }

  async function save() {
    if (!request) return;
    setSaving(true);
    try {
      await useLog
        .getState()
        .edit(
          request.bookId,
          request.session,
          withHowItWent(request.notes, { feeling, chapter }),
        );
    } catch (error) {
      // The session itself is saved; only the answers are lost.
      console.warn('[howWasIt]', error);
    } finally {
      setSaving(false);
    }
    close();
  }

  return (
    <Modal
      visible={request !== null}
      transparent
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel="Skip"
        style={styles.backdrop}
        onPress={close}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.bottom}
        pointerEvents="box-none"
      >
        <View style={styles.sheet} accessibilityViewIsModal>
          <Text style={styles.heading} accessibilityRole="header">
            How was it?
          </Text>
          <Chips
            accessibilityLabel="How it felt"
            options={FEELING_OPTIONS}
            value={feeling}
            onChange={setFeeling}
          />
          <Group>
            <TextRow
              label="Stopped at"
              value={chapter}
              onChangeText={setChapter}
              placeholder="Chapter 12"
              returnKeyType="done"
            />
          </Group>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Skip" variant="plain" onPress={close} />
            </View>
            <View style={styles.flex}>
              <Button title="Save" busy={saving} onPress={save} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((colors, type) => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  heading: { ...type.title3, color: colors.ink, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
