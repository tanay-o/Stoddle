// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial's button on a swipe from the screen's edge (1.2, F19): the main colour comes in from the
 * rim with the thumb. Let go and it closes to the middle, the button's own colour follows it in,
 * and the new tab's icon settles. Called off, the colour goes back out to the rim.
 *
 * Three discs, one over the other: the new face, then the main colour, then the old face, and the
 * two on top shrink to nothing.
 */
import React, { useEffect } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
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
import { scheduleOnRN } from 'react-native-worklets';

import { CentreWipe } from '../ui/CentreWipe';
import { ease, spring } from '../ui/motion';
import { makeStyles, sizes } from '../ui/theme';
import type { TabName } from './tabBadges';
import { sweepAlong, useTabSwipe } from './tabSwipe';
import type { Sweep } from './tabSwipe';

/** How far in from the rim the first colour comes while the thumb moves. */
const COMES_IN = 0.24;
const FIRST = {
  duration: 300,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};
const SECOND_AFTER_MS = 130;
const SECOND = {
  duration: 360,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};
/** The new icon starts this large and settles. */
const ICON_FROM = 1.22;

export function DialSwipeFace({
  sweep,
  face,
}: {
  sweep: Sweep;
  /** What the button shows on a tab. */
  face: (tab: TabName) => ReactNode;
}) {
  const styles = useStyles();
  const { closing } = sweep;
  const first = useSharedValue(1);
  const second = useSharedValue(1);
  const icon = useSharedValue(ICON_FROM);

  useEffect(() => {
    const over = () => {
      useTabSwipe.getState().setSweep(null);
      sweepAlong.value = 0;
    };
    if (!closing) return;
    first.value = withTiming(0, FIRST);
    icon.value = withDelay(
      FIRST.duration,
      withSpring(1, spring.pop),
      ReduceMotion.Never,
    );
    second.value = withDelay(
      SECOND_AFTER_MS,
      withTiming(0, SECOND, done => {
        if (done) scheduleOnRN(over);
      }),
      ReduceMotion.Never,
    );
  }, [closing, first, second, icon]);

  // Called off: gone once the colour is back at the rim.
  const goes = () => {
    if (!useTabSwipe.getState().sweep?.closing)
      useTabSwipe.getState().setSweep(null);
  };
  useAnimatedReaction(
    () => sweepAlong.value,
    (now, before) => {
      if (now === 0 && before !== null && before > 0) scheduleOnRN(goes);
    },
  );

  const old = useDerivedValue(
    () => (1 - COMES_IN * sweepAlong.value) * first.value,
  );
  const settling = useAnimatedStyle(() => ({
    transform: [{ scale: icon.value }],
  }));
  const size = sizes.dial;
  return (
    <View style={styles.face} pointerEvents="none" testID="dial-swipe">
      <View style={[styles.disc, styles.button]}>
        <Animated.View style={settling}>{face(sweep.to)}</Animated.View>
      </View>
      <CentreWipe open={second} width={size} height={size}>
        <View style={[styles.disc, styles.main]} />
      </CentreWipe>
      <CentreWipe open={old} width={size} height={size}>
        <View style={[styles.disc, styles.button]}>{face(sweep.from)}</View>
      </CentreWipe>
    </View>
  );
}

const EDGE = StyleSheet.hairlineWidth * 2;
const useStyles = makeStyles(colors => ({
  // Out over the dial's own border.
  face: {
    position: 'absolute',
    left: -EDGE,
    top: -EDGE,
    width: sizes.dial,
    height: sizes.dial,
  },
  disc: {
    width: sizes.dial,
    height: sizes.dial,
    borderRadius: sizes.dial / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: { backgroundColor: colors.buckram },
  button: {
    backgroundColor: colors.leaf,
    borderWidth: EDGE,
    borderColor: colors.rule,
  },
}));
