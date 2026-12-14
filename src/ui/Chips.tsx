// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, radius, spacing } from './theme';

interface Props<T extends string> {
  options: { value: T; label: string }[];
  /** The chosen one, or null for none. */
  value: T | null;
  /** Tapping the chosen chip again chooses none. */
  onChange: (value: T | null) => void;
  accessibilityLabel: string;
}

/** A row of word chips to choose one or none from, wrapping onto more lines, on a leaf row. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: Props<T>) {
  const styles = useStyles();
  return (
    <View
      style={styles.wrap}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            hitSlop={4}
            onPress={() => onChange(selected ? null : option.value)}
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
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: colors.leaf,
  },
  chip: {
    backgroundColor: colors.paper,
    borderRadius: radius.capsule,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  selected: { backgroundColor: colors.buckramSoft },
  pressed: { opacity: 0.7 },
  label: { ...type.subhead, color: colors.ink },
  selectedLabel: { color: colors.buckram },
}));
