// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A shelf's heading on Log: a very small icon in the shelf's own colour, its name, then how many
 * books it holds in a quieter colour.
 */
import React from 'react';
import type { ComponentType } from 'react';
import { Text, View } from 'react-native';

import type { BookStatus } from '../../domain/library';
import {
  BookmarkIcon,
  CheckIcon,
  ClockIcon,
  LendIcon,
  LogIcon,
  PauseIcon,
  PrintBookIcon,
  QuoteIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import type { Palette } from '../../ui/theme';

/** Heavier than usual, so the strokes hold at this size. */
const STROKE = 2.4;

const LOOKS: Record<
  BookStatus | 'lent' | 'borrowed' | 'picks',
  { Icon: ComponentType<IconProps>; colour: keyof Palette }
> = {
  reading: { Icon: LogIcon, colour: 'buckram' },
  next: { Icon: ClockIcon, colour: 'gilt' },
  want: { Icon: BookmarkIcon, colour: 'bloom' },
  finished: { Icon: CheckIcon, colour: 'success' },
  dnf: { Icon: PauseIcon, colour: 'danger' },
  lent: { Icon: LendIcon, colour: 'warning' },
  borrowed: { Icon: PrintBookIcon, colour: 'gilt' },
  picks: { Icon: QuoteIcon, colour: 'buckram' },
};

export function ShelfHeading({
  shelf,
  title,
  count,
}: {
  shelf: BookStatus | 'lent' | 'borrowed' | 'picks';
  title: string;
  count?: number;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { Icon, colour } = LOOKS[shelf];
  // Reading now is the main shelf: the others' headings are smaller.
  const main = shelf === 'reading';
  return (
    <View style={styles.row}>
      <Icon
        color={colors[colour]}
        size={main ? sizes.headingIcon : sizes.headingIconSmall}
        strokeWidth={STROKE}
      />
      <Text
        style={[styles.heading, !main && styles.small]}
        accessibilityRole="header"
        numberOfLines={1}
      >
        {title}
        {count === undefined ? null : (
          <Text style={styles.count}>{` · ${count}`}</Text>
        )}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
  },
  heading: { ...type.heading, color: colors.ink, flexShrink: 1 },
  small: type.headingSmall,
  count: { color: colors.faded },
}));
