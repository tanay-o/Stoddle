// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The button's icon: the tab under the thumb, else the open one (2026-12-28). When it changes, the
 * edge swipe's two colours play over it (`DialSwipeFace`): the main colour closes in from the rim,
 * the button's own follows it, and the new icon settles.
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { DiscWipe } from '../ui/DiscWipe';
import { spring } from '../ui/motion';
import { makeStyles, sizes } from '../ui/theme';
import type { TabName } from './tabBadges';
import { ICON_FROM, MAIN_AFTER_MS, MAIN_CLOSES, OLD_CLOSES } from './tabSwipe';

/** Until now the main colour hides the new icon, so a thumb moving on can still change it. */
const HIDDEN_MS = 280;

export function DialTabFace({
  tab,
  still,
  face,
}: {
  tab: TabName;
  /** Reduce Motion, or an edge swipe that plays the colours itself: the icon just changes. */
  still: boolean;
  /** What the button shows on a tab. */
  face: (tab: TabName) => ReactNode;
}) {
  const styles = useStyles();
  const [from, setFrom] = useState<TabName | null>(null);
  const shown = useRef(tab);
  const began = useRef(0);
  const turn = useRef(0);
  const old = useSharedValue(0);
  const main = useSharedValue(0);
  const icon = useSharedValue(1);

  const gone = useCallback((id: number) => {
    if (id === turn.current) setFrom(null);
  }, []);
  // Before it is drawn, so the new icon never shows ahead of the colours.
  useLayoutEffect(() => {
    if (shown.current === tab) return;
    const before = shown.current;
    shown.current = tab;
    if (still) {
      turn.current += 1;
      setFrom(null);
      icon.value = 1;
      return;
    }
    const now = Date.now();
    if (now - began.current < HIDDEN_MS) return;
    began.current = now;
    turn.current += 1;
    const id = turn.current;
    setFrom(before);
    old.value = 1;
    main.value = 1;
    icon.value = ICON_FROM;
    old.value = withTiming(0, OLD_CLOSES);
    main.value = withDelay(
      MAIN_AFTER_MS,
      withTiming(0, MAIN_CLOSES, done => {
        'worklet';
        if (done) scheduleOnRN(gone, id);
      }),
      ReduceMotion.Never,
    );
    icon.value = withDelay(
      OLD_CLOSES.duration,
      withSpring(1, spring.pop),
      ReduceMotion.Never,
    );
  }, [tab, still, old, main, icon, gone]);

  const settling = useAnimatedStyle(() => ({
    transform: [{ scale: icon.value }],
  }));
  const size = sizes.dial;
  return (
    <>
      <Animated.View style={settling} testID={`dial-face-${tab}`}>
        {face(tab)}
      </Animated.View>
      {from ? (
        <View style={styles.over} pointerEvents="none" testID="dial-tab-sweep">
          <DiscWipe open={main} size={size}>
            <View style={[styles.disc, styles.main]} />
          </DiscWipe>
          <DiscWipe open={old} size={size}>
            <View style={[styles.disc, styles.button]}>{face(from)}</View>
          </DiscWipe>
        </View>
      ) : null}
    </>
  );
}

const EDGE = StyleSheet.hairlineWidth * 2;
const useStyles = makeStyles(colors => ({
  // The face fills the button inside its border; this goes out over the border.
  over: {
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
  button: { backgroundColor: colors.leaf },
}));
