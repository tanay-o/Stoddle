// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { ReactNode } from 'react';

import {
  makeStyles,
  opacity,
  radius,
  sizes,
  spacing,
  useColors,
} from './theme';
import type { Palette } from './theme';

interface Props {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  /** primary: filled. plain: tinted, for secondary actions. danger: destructive, on leaf. */
  variant?: 'primary' | 'plain' | 'danger';
  /** Smaller, for buttons that sit inside a card. */
  compact?: boolean;
  /** Shows a spinner in place of the label. The button keeps its width and ignores taps. */
  busy?: boolean;
  icon?: ReactNode;
  accessibilityLabel?: string;
  /** The most its words may grow, where there is no room for more. */
  maxScale?: number;
}

const looks = (colors: Palette) => ({
  primary: {
    background: colors.buckram,
    pressed: colors.buckramPressed,
    label: colors.onAccent,
  },
  plain: {
    background: colors.buckramSoft,
    pressed: colors.buckramSoftPressed,
    label: colors.buckram,
  },
  danger: {
    background: colors.leaf,
    pressed: colors.pressed,
    label: colors.danger,
  },
});

export function Button({
  title,
  onPress,
  disabled = false,
  variant = 'primary',
  compact = false,
  busy = false,
  icon,
  accessibilityLabel,
  maxScale,
}: Props) {
  const colors = useColors();
  const styles = useStyles();
  const look = looks(colors)[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: pressed ? look.pressed : look.background },
        disabled && !busy && styles.disabled,
      ]}
    >
      {/* The label stays in the layout while busy, so the width doesn't change. */}
      <View style={[styles.content, busy && styles.hidden]}>
        {icon}
        <Text
          maxFontSizeMultiplier={maxScale}
          style={[
            styles.label,
            compact && styles.compactLabel,
            { color: look.label },
          ]}
        >
          {title}
        </Text>
      </View>
      {busy && (
        <View style={styles.spinner}>
          <ActivityIndicator color={look.label} />
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((_colors, type, fonts) => ({
  base: {
    minHeight: sizes.button,
    borderRadius: radius.capsule,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  compact: {
    minHeight: sizes.buttonCompact,
    borderRadius: radius.capsule,
    paddingHorizontal: 14,
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hidden: { opacity: 0 },
  spinner: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: opacity.disabled },
  label: { ...type.headline },
  compactLabel: { ...type.subhead, fontFamily: fonts.semiBold },
}));
