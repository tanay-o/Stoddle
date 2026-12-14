// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view's "Book details" row: closed as the book opens, and its arrow opens everything
 * fetched and kept about the book in place.
 */
import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronDownIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export function BookDetails({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.details}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Book details"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.label}>Book details</Text>
        <View style={open && styles.up}>
          <ChevronDownIcon color={colors.buckram} size={sizes.rowIcon} />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  details: { gap: spacing.sm },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  pressed: { backgroundColor: colors.pressed },
  label: { ...type.body, color: colors.ink },
  up: { transform: [{ rotate: '180deg' }] },
}));
