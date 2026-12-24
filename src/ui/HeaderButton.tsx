// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A header button in a quiet round, as Apple's bar buttons: Back, Info, New message. An icon sits
 * in a 36 pt circle and a word (Edit, Done) in a capsule of the same faint fill, with no border or
 * shadow, so it reads as a control without standing out. Taps reach it across 44 pt.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronRightIcon } from './icons';
import type { IconProps } from './icons';
import { makeStyles, opacity, sizes, spacing, useColors } from './theme';

interface Props {
  /** Read out; shown too when there is no icon. */
  label: string;
  icon?: React.ComponentType<IconProps>;
  /** Turned half round, such as a chevron that points back. */
  flip?: boolean;
  /** Done and Save: the word in the semibold face. */
  strong?: boolean;
  /** A tint other than the accent, such as a circle's cloth. */
  color?: string;
  /** Greyed out and not tappable, such as Save before anything has changed. */
  disabled?: boolean;
  onPress: () => void;
}

const SLOP = (sizes.minTap - sizes.headerButton) / 2;

export function HeaderButton({
  label,
  icon: Icon,
  flip,
  strong,
  color,
  disabled,
  onPress,
}: Props) {
  const colors = useColors();
  const styles = useStyles();
  const tint = color ?? colors.buckram;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={SLOP}
      style={({ pressed }) => [
        Icon ? styles.round : styles.capsule,
        disabled && styles.disabled,
        {
          backgroundColor: pressed
            ? colors.headerControlPressed
            : colors.headerControl,
        },
      ]}
    >
      {Icon ? (
        <View style={flip && styles.flip}>
          <Icon color={tint} size={ICON} />
        </View>
      ) : (
        <Text
          style={[styles.word, strong && styles.strong, { color: tint }]}
          // As much as the capsule holds.
          maxFontSizeMultiplier={1.4}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Back, for every stack: a chevron in the round. */
export function HeaderBack({
  onPress,
  color,
  disabled,
}: {
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <HeaderButton
      label="Back"
      icon={ChevronRightIcon}
      flip
      color={color}
      disabled={disabled}
      onPress={onPress}
    />
  );
}

const ICON = 20;

const useStyles = makeStyles((_colors, type, fonts) => ({
  disabled: { opacity: opacity.disabled },
  round: {
    width: sizes.headerButton,
    height: sizes.headerButton,
    borderRadius: sizes.headerButton / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsule: {
    height: sizes.headerButton,
    borderRadius: sizes.headerButton / 2,
    paddingHorizontal: spacing.row,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flip: { transform: [{ rotate: '180deg' }] },
  word: { ...type.body },
  strong: { fontFamily: fonts.semiBold },
}));
