// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The plus at the right edge of a book's page (1.2; the user's design, 2026-12-27): a dashed place for
 * one more cover, with its price under it. A tap goes to open one. With too little Bloom it says so
 * and points to how to earn more.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { UNLOCK_COST } from '../../domain/bloom';
import { haptics } from '../../ui/haptics';
import { PlusIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export function CoverPlus({
  width,
  height,
  balance,
  onPress,
  onHowToEarn,
}: {
  width: number;
  height: number;
  /** The Bloom on hand. */
  balance: number;
  onPress: () => void;
  onHowToEarn: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const cost = UNLOCK_COST.normal;
  const short = balance < cost;
  return (
    <View style={styles.all}>
      <Pressable
        testID="cover-plus"
        accessibilityRole="button"
        accessibilityLabel={`Open another cover for ${cost} Bloom`}
        accessibilityHint={short ? 'Not enough Bloom yet' : undefined}
        onPress={() => {
          if (short) {
            haptics.notEnough();
            return;
          }
          haptics.choose();
          onPress();
        }}
        hitSlop={spacing.sm}
        style={({ pressed }) => [
          styles.place,
          { width, height },
          pressed && styles.pressed,
        ]}
      >
        <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
      </Pressable>
      {short ? (
        <Pressable accessibilityRole="link" onPress={onHowToEarn} hitSlop={8}>
          <Text style={styles.quiet} maxFontSizeMultiplier={1.4}>
            Not enough Bloom yet
          </Text>
          <Text style={styles.price} maxFontSizeMultiplier={1.4}>
            How to earn
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.price} maxFontSizeMultiplier={1.4}>
          {cost} Bloom
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  all: { alignItems: 'flex-end', gap: spacing.sm },
  place: {
    borderRadius: radius.fore,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.95 }] },
  quiet: { ...type.footnote, color: colors.faded, textAlign: 'right' },
  price: {
    ...type.footnote,
    fontFamily: fonts.semiBold,
    color: colors.buckram,
    textAlign: 'right',
  },
}));
