// SPDX-License-Identifier: AGPL-3.0-or-later
/** A soft see-through bubble on the Bloom sky, and the rows and View more that sit in one. */
import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronRightIcon } from '../../../ui/icons';
import {
  makeStyles,
  opacity,
  radius,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../../ui/theme';

export function BloomBubble({
  title,
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.bubble}>
      {title ? (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** A short line in its own small bubble: a page's heading, or what is left today. */
export function BloomPill({
  text,
  heading,
}: {
  text: string;
  heading?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={styles.pill}>
      <Text
        style={heading ? styles.heading : styles.pillText}
        accessibilityRole={heading ? 'header' : undefined}
      >
        {text}
      </Text>
    </View>
  );
}

/** One line in a bubble: what, a quiet line under it, and an amount on the right. */
export function BloomLine({
  title,
  subtitle,
  value,
  testID,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  testID?: string;
}) {
  const styles = useStyles();
  return (
    <View testID={testID} style={styles.line} accessible>
      <View style={styles.lineText}>
        <Text style={styles.lineTitle}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={styles.value}>{value}</Text> : null}
    </View>
  );
}

export function ViewMore({
  label,
  onPress,
}: {
  /** What a screen reader says, as "View more history". */
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.more, pressed && styles.pressed]}
    >
      <Text style={styles.moreText}>View more</Text>
      <ChevronRightIcon color={colors.buckram} size={18} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  bubble: {
    backgroundColor: colors.bubble,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: { ...type.title3, color: colors.ink },
  pill: {
    alignSelf: 'center',
    backgroundColor: colors.bubble,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  pillText: {
    ...type.subhead,
    ...tabular,
    color: colors.ink,
    textAlign: 'center',
  },
  heading: { ...type.title3, color: colors.ink, textAlign: 'center' },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingVertical: spacing.xs,
  },
  lineText: { flex: 1, gap: 2 },
  lineTitle: { ...type.body, color: colors.ink },
  subtitle: { ...type.footnote, color: colors.faded },
  value: { ...type.body, ...tabular, color: colors.bloom },
  more: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  moreText: { ...type.body, color: colors.buckram },
  pressed: { opacity: opacity.disabled },
}));
