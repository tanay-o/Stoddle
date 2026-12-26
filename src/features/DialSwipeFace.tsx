// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial's button on a swipe from the screen's edge (1.2, F19): the main colour comes in from the
 * rim with the thumb. Let go and it closes to the middle, the button's own colour follows it in,
 * and the new tab's icon settles. Called off, the colour goes back out to the rim.
 *
 * Three discs, one over the other: the new face, then the main colour, then the old face, and the
 * two on top shrink to nothing. `closeSweep` moves them, from the gesture itself.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated';

import { DiscWipe } from '../ui/DiscWipe';
import { makeStyles, sizes } from '../ui/theme';
import type { TabName } from './tabBadges';
import {
  sweepAlong,
  sweepIcon,
  sweepMain,
  sweepOld,
  sweepTurn,
  sweepWent,
} from './tabSwipe';
import type { Sweep } from './tabSwipe';

/** How far in from the rim the first colour comes while the thumb moves. */
const COMES_IN = 0.24;

export function DialSwipeFace({
  sweep,
  face,
}: {
  sweep: Sweep;
  /** What the button shows on a tab. */
  face: (tab: TabName) => ReactNode;
}) {
  const styles = useStyles();
  const { id, closing } = sweep;

  // Another swipe can take the colours before this face has gone. It then stands as its own swipe
  // left it: the new tab's face, or the old one if it was called off.
  const left = useDerivedValue(() =>
    closing || sweepWent.value === id ? 0 : 1,
  );
  const old = useDerivedValue(() =>
    sweepTurn.value === id
      ? (1 - COMES_IN * sweepAlong.value) * sweepOld.value
      : left.value,
  );
  const main = useDerivedValue(() =>
    sweepTurn.value === id ? sweepMain.value : left.value,
  );
  const settling = useAnimatedStyle(() => ({
    transform: [{ scale: sweepTurn.value === id ? sweepIcon.value : 1 }],
  }));
  const size = sizes.dial;
  return (
    <View style={styles.face} pointerEvents="none" testID="dial-swipe">
      <View style={[styles.disc, styles.button]}>
        <Animated.View style={settling}>{face(sweep.to)}</Animated.View>
      </View>
      <DiscWipe open={main} size={size}>
        <View style={[styles.disc, styles.main]} />
      </DiscWipe>
      <DiscWipe open={old} size={size} testID="dial-swipe-old">
        <View style={[styles.disc, styles.button]}>{face(sweep.from)}</View>
      </DiscWipe>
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
