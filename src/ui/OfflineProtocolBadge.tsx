// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * "Built with Offline Protocol" (2026-12-15): the credit that Offline Protocol's App Store
 * permission asks for (LICENSE-EXCEPTION, condition (c)). It sits at the very bottom of Messages,
 * Circles and About, inside the page's own scroll, so it never covers the nav dial. Their mark,
 * drawn from the 5 by 4 pixel grid of their logo, takes the theme's `faded` grey; nothing is
 * fetched.
 */
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';

import { makeStyles, spacing, useColors } from './theme';

export const BUILT_WITH = 'Built with Offline Protocol';

/** The logo's filled cells, as [x, y, width] on its 5 by 4 grid (each one cell tall). */
const CELLS: [number, number, number][] = [
  [2, 0, 2],
  [1, 1, 2],
  [4, 1, 1],
  [0, 2, 1],
  [2, 2, 2],
  [0, 3, 3],
];

/** 12 points: each cell is 3 points, so its edges land on whole pixels. */
const MARK_HEIGHT = 12;

/** Offline Protocol's mark alone, in `color`. */
export function OfflineProtocolMark({
  color,
  height = MARK_HEIGHT,
}: {
  color: string;
  height?: number;
}) {
  return (
    <Svg width={(height * 5) / 4} height={height} viewBox="0 0 5 4">
      {CELLS.map(([x, y, w]) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={1} fill={color} />
      ))}
    </Svg>
  );
}

export function OfflineProtocolBadge({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      style={[styles.badge, style]}
      testID="offline-protocol-badge"
      accessible
      accessibilityLabel={BUILT_WITH}
    >
      <OfflineProtocolMark color={colors.faded} />
      <Text style={styles.text}>{BUILT_WITH}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: spacing.md,
  },
  text: { ...type.caption, color: colors.faded },
}));
