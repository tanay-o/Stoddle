// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The sealed card on the right of the book view's carousel (0.10.0): one card in place of every
 * locked edition. In foil, it says how many covers are left to find and what an opening costs.
 * Tapped in the middle it opens the cover pull; with too little Bloom it says so and points to how
 * to earn more.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { UNLOCK_COST } from '../../domain/bloom';
import { Foil } from '../../ui/Foil';
import { haptics } from '../../ui/haptics';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { CARD } from './LockedCard';

export function PullCard({
  lockedCount,
  balance,
  onPull,
  onHowToEarn,
  quiet,
}: {
  lockedCount: number;
  /** Left out on the cards beside the middle one: they only show the foil. */
  balance?: number;
  onPull?: () => void;
  onHowToEarn?: () => void;
  /** Drawn beside the middle card: no text to read or tap. */
  quiet?: boolean;
}) {
  const styles = useStyles();
  const short = balance !== undefined && balance < UNLOCK_COST.normal;
  const covers = `${lockedCount} ${lockedCount === 1 ? 'cover' : 'covers'} to find`;
  return (
    <Pressable
      testID="pull-card"
      accessibilityRole="button"
      accessibilityLabel={`Open a cover. ${covers}. ${UNLOCK_COST.normal} Bloom.`}
      accessible={!quiet}
      disabled={quiet}
      onPress={() => {
        if (short) {
          haptics.notEnough();
          return;
        }
        haptics.choose();
        onPull?.();
      }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Foil width={CARD.width} height={CARD.height} rx={radius.fore} />
      <View style={styles.face}>
        <Text style={styles.mark}>✦</Text>
        <Text style={styles.title}>Open a cover</Text>
        <Text style={styles.line}>{covers}</Text>
        <View style={styles.price}>
          <Text style={styles.priceText}>{UNLOCK_COST.normal} Bloom</Text>
        </View>
        {short && !quiet ? (
          <Pressable
            accessibilityRole="link"
            onPress={onHowToEarn}
            hitSlop={8}
          >
            <Text style={styles.short}>Not enough Bloom · How to earn</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  card: {
    width: CARD.width,
    height: CARD.height,
    borderRadius: radius.fore,
    overflow: 'hidden',
  },
  pressed: { transform: [{ scale: 0.97 }] },
  face: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  mark: { ...type.title1, color: colors.onBinding },
  title: { ...type.headline, color: colors.onBinding, textAlign: 'center' },
  line: { ...type.footnote, color: colors.onBinding, textAlign: 'center' },
  price: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.row,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.onBindingSoft,
  },
  priceText: { ...type.footnote, color: colors.onBinding },
  short: { ...type.caption, color: colors.onBinding, textAlign: 'center' },
}));
