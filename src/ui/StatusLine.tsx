// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { ChevronRightIcon } from './icons';
import { makeStyles, sizes, spacing, useColors } from './theme';

interface Props {
  text: string;
  tone?: 'muted' | 'danger';
  busy?: boolean;
  onPress?: () => void;
  /** What tapping does, for VoiceOver and TalkBack. */
  hint?: string;
  /** Without the rule under it, for use away from a header. */
  bare?: boolean;
  /** It opens a page. */
  chevron?: boolean;
}

/** A thin line under a header for something the whole screen depends on, such as sync starting. */
export function StatusLine({
  text,
  tone = 'muted',
  busy,
  onPress,
  hint,
  bare,
  chevron,
}: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLiveRegion="polite"
      accessibilityHint={hint}
      disabled={!onPress}
      hitSlop={{ top: 8, bottom: 8 }}
      onPress={onPress}
      style={[styles.line, !bare && styles.ruled, onPress && styles.tappable]}
    >
      {busy && <ActivityIndicator size="small" color={colors.faded} />}
      <Text style={[styles.text, tone === 'danger' && styles.danger]}>
        {text}
      </Text>
      {chevron && <ChevronRightIcon color={colors.faint} size={18} />}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  ruled: {
    backgroundColor: colors.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.rule,
  },
  tappable: { minHeight: sizes.minTap },
  text: { ...type.footnote, color: colors.faded, flexShrink: 1 },
  danger: { color: colors.danger },
}));
