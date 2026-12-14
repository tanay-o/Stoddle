// SPDX-License-Identifier: AGPL-3.0-or-later
/** The eight bindings to pick a book's cloth from, on a leaf row inside a Group. */
import React from 'react';
import { Pressable, View } from 'react-native';

import { BINDING_NAMES } from '../domain/bindings';
import type { BindingName } from '../domain/bindings';
import { BookCover } from './BookCover';
import { bindings, makeStyles, radius, sizes, spacing } from './theme';

export function BindingPicker({
  value,
  onChange,
}: {
  value: BindingName;
  onChange: (binding: BindingName) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.bindings} accessibilityRole="radiogroup">
      {BINDING_NAMES.map(option => (
        <Pressable
          key={option}
          accessibilityRole="radio"
          accessibilityLabel={bindings[option].label}
          accessibilityState={{ selected: option === value }}
          hitSlop={4}
          onPress={() => onChange(option)}
          style={[styles.binding, option === value && styles.bindingPicked]}
        >
          <BookCover binding={option} size="pick" />
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  bindings: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    minHeight: sizes.minTap,
  },
  binding: {
    padding: 3,
    borderWidth: 2,
    borderColor: colors.none,
    borderRadius: radius.sm + 3,
  },
  bindingPicked: { borderColor: colors.buckram },
}));
