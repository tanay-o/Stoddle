// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeStyles, radius } from './theme';

interface Props<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A segmented control drawn the same on both platforms: a leaf thumb on a rule track, with no shadow. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: Props<T>) {
  const styles = useStyles();
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text
              style={[styles.label, selected && styles.selectedLabel]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.rule,
    borderRadius: radius.capsule,
    padding: 2,
  },
  segment: {
    flex: 1,
    minHeight: 32,
    borderRadius: radius.capsule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.thumb },
  label: { ...type.footnote, color: colors.ink },
  selectedLabel: { fontFamily: fonts.semiBold },
}));
