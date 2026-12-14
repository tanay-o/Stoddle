// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { View } from 'react-native';

import type { BindingName } from '../domain/bindings';
import { bindings, makeStyles, useColors, sizes } from './theme';

/** A thin rounded bar; `value` is 0..1. In a circle, the fill is the binding's light stop, flat. */
export function ProgressBar({
  value,
  binding,
  large,
  thin,
  label,
}: {
  value: number;
  binding?: BindingName | null;
  /** 8 points tall instead of 6, for the one bar a screen is about. */
  large?: boolean;
  /** `sizes.thinBar` tall, under a cover on a shelf. */
  thin?: boolean;
  label?: string;
}) {
  const colors = useColors();
  const styles = useStyles();
  const clamped = Math.min(1, Math.max(0, value));
  const height = thin ? sizes.thinBar : large ? 8 : 6;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { height, borderRadius: height / 2 }]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${clamped * 100}%`,
            borderRadius: height / 2,
            backgroundColor: binding ? bindings[binding].light : colors.buckram,
          },
        ]}
      />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  track: { backgroundColor: colors.rule, overflow: 'hidden' },
  fill: { height: '100%' },
}));
