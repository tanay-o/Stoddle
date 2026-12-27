// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What waits, on the dial (2026-12-28): a ring in each kind's colour, and the number under the
 * icon. The ring lies inside one solid circle a little larger than the button, with no gap and no
 * outline. The button at rest wears the other tabs' colours; opened, they go out with the gems
 * they belong to.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  ReduceMotion,
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import type { WaitingKind } from '../domain/friendsBar';
import { RING_ARRIVES } from '../domain/motionValues';
import { duration, ease } from '../ui/motion';
import {
  makeStyles,
  sizes,
  tabular,
  useColors,
  waitingColours,
} from '../ui/theme';
import { RingParts } from '../ui/WaitingRing';

/** The solid circle a ringed gem becomes, across. */
export const GEM_BED = 70;
const GEM_LINE = 4;
const GEM_R = 30.5;
const DIAL_LINE = 4.5;
const DIAL_R = 37;
/** The solid circle the button becomes with a ring in it. */
export const DIAL_BED = 84;
/** How far in from the button's rim a new colour comes. */
const COMES_TO = 20;

/** An icon makes room for a number under it. */
export const COUNTED_ICON = 21;
export const COUNTED_LIFT = 6;

/** A gem's ring, on its solid circle. */
export function GemRing({ kinds }: { kinds: readonly WaitingKind[] }) {
  const colors = useColors();
  const styles = useStyles();
  if (kinds.length === 0) return null;
  return (
    <View
      pointerEvents="none"
      style={styles.gemRing}
      testID={`gem-ring-${kinds.join('-')}`}
    >
      <Svg width={GEM_BED} height={GEM_BED}>
        <Circle
          cx={GEM_BED / 2}
          cy={GEM_BED / 2}
          r={GEM_BED / 2}
          fill={colors.leaf}
        />
        <RingParts
          middle={GEM_BED / 2}
          r={GEM_R}
          line={GEM_LINE}
          kinds={kinds}
        />
      </Svg>
    </View>
  );
}

/** How many, under the icon. It turns with the button's fill when the gem is lit. */
export function GemCount({
  count,
  on,
}: {
  count: number;
  on?: SharedValue<number>;
}) {
  const colors = useColors();
  const styles = useStyles();
  const ink = useAnimatedStyle(() => ({
    color: interpolateColor(
      on ? on.value : 0,
      [0, 1],
      [colors.ink, colors.onAccent],
    ),
  }));
  if (count <= 0) return null;
  return (
    // The button is a fixed size, and its name says the number to a screen reader.
    <Animated.Text allowFontScaling={false} style={[styles.count, ink]}>
      {count > 99 ? '99+' : count}
    </Animated.Text>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The button's own ring at rest. A kind that wasn't waiting anywhere before comes in from the rim
 * over the button, as an edge swipe's colour does, then opens out to its place on the ring.
 */
export function DialRing({
  kinds,
  all,
  progress,
  still,
}: {
  kinds: WaitingKind[];
  /** Every kind waiting, wherever it shows: moving between tabs is no arrival. */
  all: WaitingKind[];
  progress: SharedValue<number>;
  /** Reduce Motion, or the dial is open: the ring is simply there. */
  still: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const [shown, setShown] = useState(kinds);
  const [comes, setComes] = useState<WaitingKind | null>(null);
  const latest = useRef(kinds);
  latest.current = kinds;
  const before = useRef(all);
  /** 0 to 1: in from the rim. To 2: out to the ring. To 3: gone, the ring in its place. */
  const step = useSharedValue(0);
  const settled = useCallback(() => setShown(latest.current), []);
  const gone = useCallback(() => setComes(null), []);

  const key = `${kinds.join()}|${all.join()}`;
  useEffect(() => {
    const added = kinds.find(kind => !before.current.includes(kind));
    before.current = all;
    if (!added || still) {
      setShown(kinds);
      return;
    }
    setComes(added);
    const move = (ms: number) => ({
      duration: ms,
      easing: ease.inOut,
      reduceMotion: ReduceMotion.Never,
    });
    step.value = 0;
    step.value = withSequence(
      ReduceMotion.Never,
      withTiming(1, move(RING_ARRIVES.comes)),
      withTiming(2, move(RING_ARRIVES.settles), done => {
        if (done) scheduleOnRN(settled);
      }),
      withTiming(3, move(duration.quick), done => {
        if (done) scheduleOnRN(gone);
      }),
    );
    // The key says when either list has changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Opened or stilled part-way, nothing is left half done.
  useEffect(() => {
    if (!still) return;
    setShown(latest.current);
    setComes(null);
  }, [still]);

  const leaves = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, 0.45],
      [1, 0],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        scale: interpolate(
          progress.value,
          [0, 0.45],
          [1, 1.3],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));
  const rim = sizes.dial / 2;
  const coming = useAnimatedProps(() => {
    const outer = interpolate(
      step.value,
      [1, 2],
      [rim, DIAL_R + DIAL_LINE / 2],
      Extrapolation.CLAMP,
    );
    const inner = interpolate(
      step.value,
      [0, 1, 2],
      [rim, COMES_TO, DIAL_R - DIAL_LINE / 2],
      Extrapolation.CLAMP,
    );
    return {
      r: (outer + inner) / 2,
      strokeWidth: Math.max(0, outer - inner),
      strokeOpacity: interpolate(
        step.value,
        [2, 3],
        [1, 0],
        Extrapolation.CLAMP,
      ),
    };
  });
  // The first colour to come opens the solid circle out with it.
  const first = shown.length === 0;
  const bed = useAnimatedProps(() => ({
    r: first
      ? interpolate(
          step.value,
          [1, 2],
          [rim, DIAL_BED / 2],
          Extrapolation.CLAMP,
        )
      : DIAL_BED / 2,
  }));
  if (shown.length === 0 && !comes) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dialRing, leaves]}
      testID={`dial-ring-${shown.join('-')}`}
    >
      <Svg width={DIAL_BED} height={DIAL_BED}>
        <AnimatedCircle
          cx={DIAL_BED / 2}
          cy={DIAL_BED / 2}
          fill={colors.leaf}
          animatedProps={bed}
        />
        <RingParts
          middle={DIAL_BED / 2}
          r={DIAL_R}
          line={DIAL_LINE}
          kinds={shown}
        />
        {comes ? (
          <AnimatedCircle
            testID="dial-ring-coming"
            cx={DIAL_BED / 2}
            cy={DIAL_BED / 2}
            fill="none"
            stroke={waitingColours[comes]}
            animatedProps={coming}
          />
        ) : null}
      </Svg>
    </Animated.View>
  );
}

const COUNT_LINE = 16;
const useStyles = makeStyles((_colors, type, fonts) => ({
  gemRing: {
    position: 'absolute',
    left: (sizes.dialOption - GEM_BED) / 2,
    top: (sizes.dialOption - GEM_BED) / 2,
  },
  dialRing: {
    position: 'absolute',
    top: (sizes.dial - DIAL_BED) / 2,
    alignSelf: 'center',
  },
  count: {
    ...type.footnote,
    ...tabular,
    fontFamily: fonts.semiBold,
    lineHeight: COUNT_LINE,
    position: 'absolute',
    left: 0,
    right: 0,
    // Its middle 13.5 points under the button's.
    top:
      sizes.dialOption / 2 +
      13.5 -
      COUNT_LINE / 2 -
      StyleSheet.hairlineWidth * 2,
    textAlign: 'center',
  },
}));
