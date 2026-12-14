// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A long list in a `Group` shows its first three, then an arrow that opens the rest in place and
 * closes them again. The arrow is returned as a row of its own, so the group still draws its
 * dividers.
 */
import React, { useState } from 'react';
import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';

import { ChevronDownIcon } from '../../ui/icons';
import { makeStyles, sizes, useColors } from '../../ui/theme';

export const CAP = 3;

export function useCapped<T>(
  items: T[],
  noun: string,
): { shown: T[]; more: ReactElement | null } {
  const [open, setOpen] = useState(false);
  if (items.length <= CAP) return { shown: items, more: null };
  return {
    shown: open ? items : items.slice(0, CAP),
    more: (
      <MoreRow
        key="more"
        open={open}
        label={open ? `Show fewer ${noun}` : `Show all ${noun}`}
        onPress={() => setOpen(!open)}
      />
    ),
  };
}

function MoreRow({
  open,
  label,
  onPress,
}: {
  open: boolean;
  label: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [styles.more, pressed && styles.pressed]}
    >
      <View style={open && styles.up}>
        <ChevronDownIcon color={colors.buckram} size={sizes.rowIcon} />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(colors => ({
  more: {
    minHeight: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.leaf,
  },
  pressed: { backgroundColor: colors.pressed },
  up: { transform: [{ rotate: '180deg' }] },
}));
