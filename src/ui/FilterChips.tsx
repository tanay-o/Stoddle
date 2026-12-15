// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

import { makeStyles, radius, sizes, spacing } from './theme';

interface Props<T extends string> {
  options: { value: T; label: string }[];
  /** The chosen one: there is always one. */
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** A row of filter chips, one always chosen (Messages: All, Unread, Direct, Circles). */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: Props<T>) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroller}
      contentContainerStyle={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.chip,
              selected && styles.selected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.label, selected && styles.selectedLabel]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  /**
   * A ScrollView grows by default: on a page whose content grows to fill the screen (Messages
   * with a short inbox), the row took the spare height and stretched the chips tall.
   */
  scroller: { flexGrow: 0 },
  row: { gap: spacing.sm, paddingHorizontal: spacing.md },
  chip: {
    minHeight: sizes.minTap,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  selected: { backgroundColor: colors.buckramSoft },
  pressed: { opacity: 0.7 },
  label: { ...type.subhead, color: colors.ink },
  selectedLabel: { color: colors.buckram, fontFamily: fonts.semiBold },
}));
