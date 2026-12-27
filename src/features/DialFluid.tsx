// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The open dial joins a tab's gem like two drops of water (2026-12-28): the tab you are on, until
 * the thumb is on another. Then the neck parts in the middle: the old tab's half pulls back into its
 * gem, the dial's half swings to the next tab, and that tab's own half comes out and takes hold of
 * it midway. It is drawn back in with the gem that was chosen.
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
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { OUTER, optionOffset, optionTravel } from '../domain/dial';
import { JOINS, half, neck, waistAt } from '../domain/fluid';
import type { Neck } from '../domain/fluid';
import { duration } from '../ui/motion';
import { sizes, useColors } from '../ui/theme';
import { GEM_BED } from './DialRings';

const BUTTON = sizes.dial / 2;
const BED = GEM_BED / 2;
const GEM = sizes.dialOption / 2;
/** Loose, so the neck sways before it rests. */
const SWAY = {
  mass: 1,
  stiffness: 130,
  damping: 8,
  reduceMotion: ReduceMotion.Never,
};
/** The dial's half swinging from one tab to the next. */
const SWING = {
  mass: 1,
  stiffness: 210,
  damping: 24,
  reduceMotion: ReduceMotion.Never,
};
/** A tab's half coming out: it takes hold, thickens past its rest and settles. */
const GRAB = {
  mass: 1,
  stiffness: 120,
  damping: 13,
  reduceMotion: ReduceMotion.Never,
};
/** The half left behind pulls back, and the next waits until the neck has parted. */
const LETS_GO = { duration: 260, reduceMotion: ReduceMotion.Never };
const GRABS_AFTER_MS = 150;
/** How far the dial's half still reaches while it holds nothing. */
const REACHES = 0.66;
const LIT = { duration: duration.quick, reduceMotion: ReduceMotion.Never };

/** One tab's hold on the dial: 0 has none, `JOINS` just touches, 1 is at rest. */
function useHold(
  tab: number,
  target: SharedValue<number>,
  litIndex: SharedValue<number>,
  progress: SharedValue<number>,
  still: boolean,
) {
  const link = useSharedValue(target.value === tab ? 1 : 0);
  useAnimatedReaction(
    () => target.value,
    (to, before) => {
      if (to === before) return;
      const on = to === tab;
      if (still || progress.value <= 0.05) {
        link.value = on ? 1 : 0;
      } else if (!on) {
        if (link.value !== 0) link.value = withTiming(0, LETS_GO);
      } else if (before !== null && before >= 0 && link.value < 0.1) {
        link.value = withDelay(
          GRABS_AFTER_MS,
          withSpring(1, GRAB),
          ReduceMotion.Never,
        );
      } else link.value = withSpring(1, GRAB);
    },
    [tab, still],
  );
  const lit = useDerivedValue(() =>
    withTiming(litIndex.value === tab ? 1 : 0, LIT),
  );
  return { link, lit };
}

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
  // One for each tab the dial can have.
  const args = [target, litIndex, progress, reduceMotion] as const;
  const first = useHold(0, ...args);
  const second = useHold(1, ...args);
  const third = useHold(2, ...args);
  const fourth = useHold(3, ...args);
  const fifth = useHold(4, ...args);

  /** Where the dial's half points, in degrees, and whether it is out at all. */
  const aim = useSharedValue(angles[target.value] ?? 90);
  const reach = useSharedValue(target.value >= 0 ? 1 : 0);
  useAnimatedReaction(
    () => target.value,
    (to, before) => {
      const moves = !reduceMotion && progress.value > 0.05;
      const on = to >= 0 && to < angles.length;
      if (on)
        aim.value =
          moves && reach.value > 0.05 && before !== null
            ? withSpring(angles[to], SWING)
            : angles[to];
      reach.value = moves
        ? on
          ? withSpring(1, SWING)
          : withTiming(0, LIT)
        : on
        ? 1
        : 0;
    },
    [angles, reduceMotion],
  );

  // The neck sways once as the gems land.
  const sway = useSharedValue(0);
  useAnimatedReaction(
    () => progress.value > 0.5,
    (out, before) => {
      if (reduceMotion || out === before) return;
      if (out) sway.value = withSpring(1, SWAY);
      else if (before) sway.value = withTiming(0, LIT);
    },
    [reduceMotion],
  );

  const path = useDerivedValue(() => {
    const shape = Skia.PathBuilder.Make();
    const holds = [first, second, third, fourth, fifth];
    const idle =
      reach.value <= 0.001 && holds.every(hold => hold.link.value <= 0.001);
    if (progress.value <= 0 || idle) return shape.build();
    const pull = reduceMotion ? 0 : sway.value - 1;
    const a = BUTTON * held.value - 0.5;

    /** A point `d` along the line at this angle, and `w` out from it, as the canvas has it. */
    const spot = (angle: number, d: number, w: number): [number, number] => {
      'worklet';
      const end = optionOffset(angle, 1);
      return [middle + end.x * d + end.y * w, middle + end.y * d - end.x * w];
    };
    const curve = (
      angle: number,
      one: { at: number; out: number },
      two: { at: number; out: number },
      to: { at: number; out: number },
      side: number,
    ) => {
      'worklet';
      const [x1, y1] = spot(angle, one.at, one.out * side);
      const [x2, y2] = spot(angle, two.at, two.out * side);
      const [x3, y3] = spot(angle, to.at, to.out * side);
      shape.cubicTo(x1, y1, x2, y2, x3, y3);
    };
    /** One half of a parted neck. Every part turns the same way round, so none cuts another out. */
    const drawHalf = (
      angle: number,
      n: Neck,
      side: 'dial' | 'tab',
      out: number,
    ) => {
      'worklet';
      const h = half(n, side, out);
      const s = side === 'dial' ? 1 : -1;
      const before = { at: h.nose.at - s * h.nose.out * 0.8, out: h.nose.out };
      const round = { at: h.nose.at + s * h.nose.out * 0.55, out: h.nose.out };
      const tip = { at: h.tip, out: 0 };
      const end = { at: h.tip, out: h.nose.out * 0.55 };
      shape.moveTo(...spot(angle, h.start.at, h.start.out * s));
      curve(angle, h.handle, before, h.nose, s);
      curve(angle, round, end, tip, s);
      curve(angle, end, round, h.nose, -s);
      curve(angle, before, h.handle, h.start, -s);
      shape.close();
    };

    shape.addCircle(middle, middle, a);
    let near = 0;
    let nearAngle = 90;
    let joined = false;
    for (let i = 0; i < angles.length && i < holds.length; i++) {
      const link = holds[i].link.value;
      if (link <= 0.001) continue;
      const along = reduceMotion
        ? 1
        : optionTravel(progress.value, turns[i], stagger);
      // The gem grows into the solid circle as it takes hold.
      const firm = Math.min(1, link);
      const b =
        (GEM + (BED - GEM) * firm) *
        (0.4 + 0.6 * Math.min(1, along)) *
        (1 + (litScale - 1) * holds[i].lit.value);
      const apart = radius * along;
      const [gx, gy] = spot(angles[i], apart, 0);
      shape.addCircle(gx, gy, b);
      if (link > near) {
        near = link;
        nearAngle = angles[i];
      }
      const n = neck(a, b, apart, radius, pull);
      if (!n) {
        joined = joined || link >= JOINS;
        continue;
      }
      if (link < JOINS) {
        drawHalf(angles[i], n, 'tab', link / JOINS);
        continue;
      }
      joined = true;
      const { from, fromHandle, waist, level, lean, toHandle, to } = n;
      const thin = waistAt(n, link);
      const mid = { at: waist.at, out: thin };
      const before = { at: waist.at - level, out: thin - lean };
      const after = { at: waist.at + level, out: thin + lean };
      const angle = angles[i];
      // Out along one side, across the gem, and back along the other.
      shape.moveTo(...spot(angle, from.at, from.out));
      curve(angle, fromHandle, before, mid, 1);
      curve(angle, after, toHandle, to, 1);
      shape.lineTo(...spot(angle, to.at, -to.out));
      curve(angle, toHandle, after, mid, -1);
      curve(angle, before, fromHandle, from, -1);
      shape.close();
    }
    if (joined || reduceMotion) return shape.build();
    // Nothing holds it: the dial's half reaches out, and turns to meet the tab's as that comes.
    const out = Math.max(
      REACHES * Math.max(0, reach.value),
      Math.min(1, near / JOINS),
    );
    const n = neck(a, BED, radius * Math.min(1, progress.value), radius, pull);
    if (!n || out <= 0.001) return shape.build();
    const meets = Math.min(1, Math.max(0, near / JOINS - 0.4) / 0.6);
    const angle = aim.value + (nearAngle - aim.value) * meets;
    drawHalf(angle, n, 'dial', out);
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
