// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Opens what it holds from a point: a circle that grows over what is under it, with a crisp edge
 * and no fade (F22). The goals questions open from the dial with it, and the dial's face changes to
 * the year and back. What it holds stays still while the circle grows.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { DerivedValue, SharedValue } from 'react-native-reanimated';

export function CentreWipe({
  open,
  width,
  height,
  x = width / 2,
  y = height / 2,
  children,
  testID,
}: {
  /** 0 for nothing, 1 for all of it. */
  open: Pick<SharedValue<number>, 'value'> | DerivedValue<number>;
  width: number;
  height: number;
  /** The point it opens from, inside itself. */
  x?: number;
  y?: number;
  children: ReactNode;
  testID?: string;
}) {
  const full = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const circle = useAnimatedStyle(() => {
    const r = Math.max(0, open.value) * full;
    return {
      left: x - r,
      top: y - r,
      width: 2 * r,
      height: 2 * r,
      borderRadius: r,
    };
  });
  const still = useAnimatedStyle(() => {
    const r = Math.max(0, open.value) * full;
    return { left: r - x, top: r - y };
  });
  return (
    <View
      style={[styles.room, { width, height }]}
      pointerEvents="box-none"
      testID={testID}
    >
      <Animated.View style={[styles.circle, circle]}>
        <Animated.View style={[styles.held, { width, height }, still]}>
          {children}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  circle: { position: 'absolute', overflow: 'hidden' },
  held: { position: 'absolute' },
});
