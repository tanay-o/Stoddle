// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What finishing a book asks: a rating in half stars and a review, both optional. It starts from
 * the book's current answers, so Skip and Save never lose what you had; an earlier read keeps its
 * own in `book_reads`.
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

import { cleanAnswers } from '../../domain/library';
import type { FinishAnswers, FinishSummary } from '../../domain/library';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { StarRating } from '../../ui/StarRating';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { FinishCard } from './FinishCard';

export function FinishSheet({
  visible,
  title,
  heading,
  initial,
  summary,
  onCancel,
  onSave,
}: {
  visible: boolean;
  /** The book's title. */
  title: string;
  /** "You finished it" when finishing, "Your rating" when rating again. */
  heading: string;
  initial: FinishAnswers;
  /** Once saved, the summary card shows in place of the questions; Done closes it. */
  summary: FinishSummary | null;
  onCancel: () => void;
  /** Skip saves `initial` unchanged. */
  onSave: (answers: FinishAnswers) => Promise<void>;
}) {
  const styles = useStyles();
  const [rating, setRating] = useState<number | null>(initial.rating);
  const [review, setReview] = useState(initial.review ?? '');
  const [saving, setSaving] = useState<'skip' | 'save' | null>(null);

  useEffect(() => {
    if (visible) {
      setRating(initial.rating);
      setReview(initial.review ?? '');
    }
  }, [visible, initial.rating, initial.review]);

  async function save(answers: FinishAnswers, which: 'skip' | 'save') {
    setSaving(which);
    try {
      await onSave(answers);
    } finally {
      setSaving(null);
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
          {summary ? (
            <FinishCard title={title} summary={summary} onClose={onCancel} />
          ) : (
            <>
              <Text style={styles.heading} accessibilityRole="header">
                {heading}
              </Text>
              <Text style={styles.title}>{title}</Text>
              <View style={styles.stars}>
                <StarRating value={rating} onChange={setRating} />
              </View>
              <Text style={styles.hint}>
                Tap the same star again for a half.
                {rating !== null && (
                  <Text
                    style={styles.clear}
                    accessibilityRole="button"
                    onPress={() => setRating(null)}
                  >
                    {'  Clear'}
                  </Text>
                )}
              </Text>
              <Group>
                <TextRow
                  label="Review"
                  value={review}
                  onChangeText={setReview}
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
                      save(cleanAnswers({ rating, review }), 'save')
                    }
                  />
                </View>
              </View>
            </>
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
  heading: { ...type.title3, color: colors.ink, textAlign: 'center' },
  title: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  stars: { alignItems: 'center' },
  hint: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  clear: { color: colors.buckram },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
}));
