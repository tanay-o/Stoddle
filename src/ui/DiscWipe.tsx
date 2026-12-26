// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A round face that opens from its middle or closes to it, with a crisp edge and no fade, while
 * what it holds keeps its size. `CentreWipe` for a disc: it only scales, so nothing is laid out
 * again while it moves, and it stays smooth while a page is being drawn.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { DerivedValue, SharedValue } from 'react-native-reanimated';

/** Never quite nothing, as what is inside is scaled by one over it. */
const LEAST = 0.001;

export function DiscWipe({
  open,
  size,
  children,
  testID,
}: {
  /** 0 for nothing, 1 for all of it. */
  open: Pick<SharedValue<number>, 'value'> | DerivedValue<number>;
  size: number;
  children: ReactNode;
  testID?: string;
}) {
  const disc = useAnimatedStyle(() => ({
    opacity: open.value > LEAST ? 1 : 0,
    transform: [{ scale: Math.max(LEAST, open.value) }],
  }));
  const still = useAnimatedStyle(() => ({
    transform: [{ scale: 1 / Math.max(LEAST, open.value) }],
  }));
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Animated.View
      style={[styles.disc, round, disc]}
      pointerEvents="none"
      testID={testID}
    >
      <Animated.View style={still}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disc: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
});
