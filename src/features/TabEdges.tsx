// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A tab's page, which follows a swipe in from the screen's edge to the tab beside it (1.2, F19).
 * At the first and last tab it gives a little and springs back.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import {
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { END_GIVE, PULL_MOST, SLIDE_MS } from '../domain/edgeSwipe';
import type { Edge } from '../domain/edgeSwipe';
import { EdgeSwipeView, useEdgeSwipe } from '../ui/EdgeSwipe';
import { haptics } from '../ui/haptics';
import { duration, ease } from '../ui/motion';
import { sweepAlong, useTabSwipe } from './tabSwipe';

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

  const edge = useEdgeSwipe({
    left: around !== null,
    right: around !== null,
    leftMost: around?.before ? PULL_MOST : END_GIVE,
    rightMost: around?.next ? PULL_MOST : END_GIVE,
    pull,
    along: sweepAlong,
    after: 'caller',
    testID: `tab-${tab}`,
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

  return (
    <EdgeSwipeView edge={edge} style={styles.page} testID={`tab-page-${tab}`}>
      {children}
    </EdgeSwipeView>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
