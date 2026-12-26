// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A tab's page, which follows a swipe in from the screen's edge to the tab beside it (1.2, F19).
 * At the first and last tab it gives a little and springs back.
 *
 * It also brings its own page in and out when the tab changes. A page in front always ends fully
 * shown and in its place; one that has left waits hidden.
 */
import React, { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { END_GIVE, PULL_MOST, SLIDE_MS } from '../domain/edgeSwipe';
import type { Edge } from '../domain/edgeSwipe';
import { EdgeSwipeView, useEdgeSwipe } from '../ui/EdgeSwipe';
import { haptics } from '../ui/haptics';
import { duration, ease } from '../ui/motion';
import { useColors } from '../ui/theme';
import {
  beginSweep,
  closeSweep,
  sweepAlong,
  tabMove,
  useTabSwipe,
} from './tabSwipe';

export function TabEdges({
  tab,
  children,
}: {
  tab: string;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const around = useTabSwipe(state =>
    state.around?.current === tab ? state.around : null,
  );
  const pull = useSharedValue(0);
  const beside = (edge: Edge) =>
    (edge === 'right' ? around?.next : around?.before) ?? null;

  // The dial's colours, only when there is a tab to go to.
  const fromLeft = !still && beside('left') !== null;
  const fromRight = !still && beside('right') !== null;

  const edge = useEdgeSwipe({
    left: around !== null,
    right: around !== null,
    leftMost: around?.before ? PULL_MOST : END_GIVE,
    rightMost: around?.next ? PULL_MOST : END_GIVE,
    pull,
    along: sweepAlong,
    after: 'caller',
    testID: `tab-${tab}`,
    begins: from => {
      'worklet';
      if (from === 'left' ? fromLeft : fromRight) beginSweep();
    },
    letsGo: from => {
      'worklet';
      if (from === 'left' ? fromLeft : fromRight) closeSweep();
    },
    onStart: from => {
      const to = beside(from);
      if (!around?.current || !to) return;
      around.prepare(to);
      if (!still)
        useTabSwipe
          .getState()
          .setSweep({ from: around.current, to, closing: false });
    },
    onSwipe: from => {
      const to = beside(from);
      const back = {
        duration: to ? SLIDE_MS : duration.standard,
        easing: ease.out,
      };
      if (!around?.current || !to) {
        haptics.swipe();
        pull.value = withTiming(0, back);
        return;
      }
      const { sweep, setSlide, setSweep } = useTabSwipe.getState();
      haptics.choose();
      if (sweep) setSweep({ ...sweep, closing: true });
      setSlide({ from: around.current, to, edge: from });
      around.go(to);
      // It goes on from where the thumb left it, as the navigator slides it out.
      pull.value = withTiming(0, back);
    },
    onCancel: from => {
      if (!beside(from)) haptics.swipe();
    },
  });

  const colors = useColors();
  const moved = useTabMove(tab, still);
  return (
    <Animated.View
      style={[styles.page, { backgroundColor: colors.paper }, moved]}
      testID={`tab-scene-${tab}`}
    >
      <EdgeSwipeView edge={edge} style={styles.page} testID={`tab-page-${tab}`}>
        {children}
      </EdgeSwipeView>
    </Animated.View>
  );
}

/** The page's place and how much of it shows, as its tab comes to the front or leaves it. */
function useTabMove(tab: string, still: boolean) {
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const shown = useSharedValue(focused ? 1 : 0);
  const was = useRef(focused);
  // Only a change of tab moves it: a new width or setting does not.
  const latest = useRef({ width, still });
  latest.current = { width, still };

  useLayoutEffect(() => {
    if (was.current === focused) return;
    was.current = focused;
    const now = latest.current;
    const { slide } = useTabSwipe.getState();
    const move = tabMove(slide, tab, focused, now.still);
    // Reduce Motion is dealt with above: what is left is a fade, which stays.
    const timing = {
      duration: move.ms,
      easing: ease.out,
      reduceMotion: ReduceMotion.Never,
    };
    x.value = move.from * now.width;
    if (move.fades) {
      shown.value = withTiming(focused ? 1 : 0, timing);
      return;
    }
    shown.value = 1;
    x.value = withTiming(move.to * now.width, timing, done => {
      // Gone: hidden until its tab is chosen again.
      if (done && !focused) shown.value = 0;
    });
  }, [focused, tab, x, shown]);

  return useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: x.value }],
  }));
}

const styles = StyleSheet.create({ page: { flex: 1 } });
