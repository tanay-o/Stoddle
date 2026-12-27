// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The open dial flows into a gem, like two drops of water (2026-12-28, in the bookmark's place): the
 * tab you are on, until the thumb is on another, and then that one. As the gems leave, the neck
 * stretches and thins; as the thumb moves on, the drop slides along the arc with it and sways. It is
 * drawn back in with the gem that was chosen.
 *
 * One Skia shape, made on the UI thread from the numbers that move the gems themselves, so they
 * can't drift apart. The button and the gems are drawn over it. With Reduce Motion it only fades.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import Animated, {
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { OUTER, optionOffset, optionTravel } from '../domain/dial';
import { neck } from '../domain/fluid';
import { duration } from '../ui/motion';
import { sizes, useColors } from '../ui/theme';
import { GEM_BED } from './DialRings';

const BUTTON = sizes.dial / 2;
const BED = GEM_BED / 2;
/** Loose, so the neck sways before it rests. */
const SWAY = {
  mass: 1,
  stiffness: 130,
  damping: 8,
  reduceMotion: ReduceMotion.Never,
};
/** From one gem to the next: quick, and just past it before it rests. */
const SLIDE = {
  mass: 1,
  stiffness: 240,
  damping: 22,
  reduceMotion: ReduceMotion.Never,
};
/** The push a thumb moving to another gem gives it. */
const NUDGE = 5;
const LIT = { duration: duration.quick, reduceMotion: ReduceMotion.Never };

export function DialFluid({
  home,
  ringTab,
  angles,
  turns,
  radius,
  stagger,
  litScale,
  progress,
  held,
  litIndex,
  left,
  bottom,
  reduceMotion,
}: {
  /** Where it rests with no thumb on a gem: the open tab, or the one just chosen. -1 for none. */
  home: SharedValue<number>;
  /** The tab whose own gems are out, which it stays with while the thumb is on those. */
  ringTab: SharedValue<number>;
  angles: number[];
  /** Each gem's turn to leave the dial. */
  turns: number[];
  radius: number;
  stagger: number;
  /** How much a lit gem grows. */
  litScale: number;
  /** The fan, 0 to 1 and a little past it. */
  progress: SharedValue<number>;
  /** The button's own scale under a thumb. */
  held: SharedValue<number>;
  litIndex: SharedValue<number>;
  /** The button's middle, from the left and the bottom of the screen. */
  left: number;
  bottom: number;
  reduceMotion: boolean;
}) {
  const colors = useColors();
  const middle = radius + BED * litScale + 12;

  const target = useDerivedValue(() => {
    const at = litIndex.value;
    if (at >= OUTER && ringTab.value >= 0) return ringTab.value;
    return at >= 0 && at < angles.length ? at : home.value;
  });
  /** Where on the arc the drop is, in degrees, and how far out: 0 while it has no gem. */
  const aim = useSharedValue(angles[target.value] ?? 90);
  const reach = useSharedValue(target.value >= 0 ? 1 : 0);
  useAnimatedReaction(
    () => target.value,
    (to, before) => {
      const slides = !reduceMotion && progress.value > 0.05;
      if (to < 0 || to >= angles.length) {
        reach.value = slides ? withTiming(0, LIT) : 0;
        return;
      }
      // From none it comes out of the button where it is needed.
      const from = before !== null && before >= 0 && reach.value > 0.05;
      aim.value = slides && from ? withSpring(angles[to], SLIDE) : angles[to];
      reach.value = slides ? withSpring(1, SLIDE) : 1;
    },
    [angles, reduceMotion],
  );

  const sway = useSharedValue(0);
  useAnimatedReaction(
    () => ({ out: progress.value > 0.5, at: target.value }),
    (now, before) => {
      if (reduceMotion) return;
      if (!now.out) {
        if (before?.out) sway.value = withTiming(0, LIT);
        return;
      }
      if (!before?.out) sway.value = withSpring(1, SWAY);
      else if (now.at !== before.at)
        sway.value = withSpring(1, { ...SWAY, velocity: NUDGE });
    },
    [reduceMotion],
  );
  const lit = useDerivedValue(() =>
    withTiming(litIndex.value === target.value ? 1 : 0, LIT),
  );

  const path = useDerivedValue(() => {
    const shape = Skia.PathBuilder.Make();
    const at = target.value;
    if (at < 0 || at >= angles.length || progress.value <= 0)
      return shape.build();
    const along = reduceMotion
      ? 1
      : optionTravel(progress.value, turns[at], stagger) *
        Math.max(0, reach.value);
    const a = BUTTON * held.value - 0.5;
    const b =
      BED * (0.4 + 0.6 * Math.min(1, along)) * (1 + (litScale - 1) * lit.value);
    const end = optionOffset(aim.value, radius);
    // Along the line to the gem, and across it.
    const ux = end.x / radius;
    const uy = end.y / radius;
    const x = (d: number, w: number) => {
      'worklet';
      return middle + ux * d - uy * w;
    };
    const y = (d: number, w: number) => {
      'worklet';
      return middle + uy * d + ux * w;
    };
    const apart = radius * along;
    shape.addCircle(middle, middle, a);
    shape.addCircle(x(apart, 0), y(apart, 0), b);
    const n = neck(a, b, apart, radius, reduceMotion ? 0 : sway.value - 1);
    if (!n) return shape.build();
    const { from, fromHandle, waist, level, lean, toHandle, to } = n;
    const near = waist.at - level;
    const far = waist.at + level;
    const nearOut = waist.out - lean;
    const farOut = waist.out + lean;
    // Out along one side, across the gem, and back along the other.
    shape.moveTo(x(from.at, from.out), y(from.at, from.out));
    shape.cubicTo(
      x(fromHandle.at, fromHandle.out),
      y(fromHandle.at, fromHandle.out),
      x(near, nearOut),
      y(near, nearOut),
      x(waist.at, waist.out),
      y(waist.at, waist.out),
    );
    shape.cubicTo(
      x(far, farOut),
      y(far, farOut),
      x(toHandle.at, toHandle.out),
      y(toHandle.at, toHandle.out),
      x(to.at, to.out),
      y(to.at, to.out),
    );
    shape.lineTo(x(to.at, -to.out), y(to.at, -to.out));
    shape.cubicTo(
      x(toHandle.at, -toHandle.out),
      y(toHandle.at, -toHandle.out),
      x(far, -farOut),
      y(far, -farOut),
      x(waist.at, -waist.out),
      y(waist.at, -waist.out),
    );
    shape.cubicTo(
      x(near, -nearOut),
      y(near, -nearOut),
      x(fromHandle.at, -fromHandle.out),
      y(fromHandle.at, -fromHandle.out),
      x(from.at, -from.out),
      y(from.at, -from.out),
    );
    shape.close();
    return shape.build();
  }, [angles, turns, radius, stagger, litScale, middle, reduceMotion]);

  const shown = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? Math.min(1, Math.max(0, progress.value))
      : progress.value > 0
      ? 1
      : 0,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      testID="nav-dial-fluid"
      style={[
        styles.box,
        {
          width: middle * 2,
          height: middle * 2,
          left: left - middle,
          bottom: bottom - middle,
        },
        shown,
      ]}
    >
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={path} color={colors.leaf} />
      </Canvas>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ box: { position: 'absolute' } });
