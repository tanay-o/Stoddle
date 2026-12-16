// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dotted Find more covers box (2026-12-16, user's decision): on the right of the book view's
 * carousel, in the sealed pull card's place, while none of the book's locked edition covers is on
 * the phone. Tapped, it downloads them (`useEditionCovers.findMore`) and fills a progress bar,
 * "2 of 3"; once they are in, the pull card takes its place.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics } from '../../ui/haptics';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { CARD } from './LockedCard';

export function FindMoreCard({
  toFind,
  progress,
  onFind,
  quiet,
}: {
  /** How many covers a tap downloads. */
  toFind: number;
  /** While they download: how far along. */
  progress?: { done: number; total: number } | null;
  onFind?: () => void;
  /** Drawn beside the middle card: no text to read or tap. */
  quiet?: boolean;
}) {
  const styles = useStyles();
  const editions = `${toFind} ${toFind === 1 ? 'edition' : 'editions'}`;
  const share = progress
    ? Math.min(1, progress.done / Math.max(1, progress.total))
    : 0;
  return (
    <Pressable
      testID="find-more-card"
      accessibilityRole="button"
      accessibilityLabel={
        progress
          ? `Finding covers, ${progress.done} of ${progress.total}`
          : `Find more covers. ${editions}.`
      }
      accessibilityState={{ busy: !!progress }}
      accessible={!quiet}
      disabled={quiet || !!progress}
      onPress={() => {
        haptics.choose();
        onFind?.();
      }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Text style={styles.mark}>+</Text>
      <Text style={styles.title}>Find more covers</Text>
      {progress ? (
        <>
          <View style={styles.track}>
            <View
              testID="find-more-bar"
              style={[styles.bar, { width: `${share * 100}%` }]}
            />
          </View>
          <Text style={styles.line}>
            {Math.min(progress.done + 1, progress.total)} of {progress.total}
          </Text>
        </>
      ) : (
        <Text style={styles.line}>{editions}</Text>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  card: {
    width: CARD.width,
    height: CARD.height,
    borderRadius: radius.fore,
    borderWidth: 2,
    borderStyle: 'dotted',
    borderColor: colors.faded,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  mark: { ...type.title1, color: colors.faded },
  title: { ...type.headline, color: colors.ink, textAlign: 'center' },
  line: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  track: {
    alignSelf: 'stretch',
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.rule,
    overflow: 'hidden',
  },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.buckram },
}));
