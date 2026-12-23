// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The way back a page draws itself, where there is no stack header to draw it: the pages that open
 * over the book view (contained modals, so the dial stays drawn), Log reading, Scan a page and
 * setup. It is the stack header's own arrow, in the same place.
 */
import React from 'react';
import { View } from 'react-native';

import { HeaderBack } from './HeaderButton';
import { makeStyles, sizes, spacing } from './theme';

interface Props {
  onPress: () => void;
  /** Greyed out while leaving would cut something short, such as a restore. */
  disabled?: boolean;
}

export function BackButton({ onPress, disabled }: Props) {
  return <HeaderBack onPress={onPress} disabled={disabled} />;
}

/** The arrow in a bar of its own, as tall as the stack header's. `top` is the status bar's inset. */
export function BackBar({ top = 0, ...button }: Props & { top?: number }) {
  const styles = useStyles();
  return (
    <View
      testID="back-bar"
      pointerEvents="box-none"
      style={[styles.bar, { paddingTop: top }]}
    >
      <View style={styles.row} pointerEvents="box-none">
        <BackButton {...button} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  bar: { paddingHorizontal: spacing.md },
  row: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
  },
}));
