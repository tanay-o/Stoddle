// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Changing tabs with a swipe (1.2, F19), shared by its three parts: the dial says which tabs are
 * either side and how to go there (`NavDial`), each tab's page follows the thumb (`TabEdges`), and
 * the tab navigator slides one page out and the next one in (`tabMotion`).
 */
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { makeMutable } from 'react-native-reanimated';
import { create } from 'zustand';

import { SLIDE_MS } from '../domain/edgeSwipe';
import type { Edge } from '../domain/edgeSwipe';
import { duration, ease } from '../ui/motion';
import { TAB_FADE } from '../ui/navigation';
import type { TabName } from './tabBadges';

/** What the dial knows. */
export interface TabsAround {
  current: TabName | null;
  before: TabName | null;
  next: TabName | null;
  go: (tab: TabName) => void;
  /** Draws a tab ahead of the slide, the first time it is opened. */
  prepare: (tab: TabName) => void;
}

export interface Slide {
  from: TabName;
  to: TabName;
  /** The edge the swipe came from, and so the side the new tab comes in from. */
  edge: Edge;
}

/** The dial's two colours: following the thumb, then closing to the middle. */
export interface Sweep {
  from: TabName;
  to: TabName;
  closing: boolean;
}

interface TabSwipeState {
  /** Null while the edges don't change tabs. */
  around: TabsAround | null;
  setAround(around: TabsAround | null): void;
  slide: Slide | null;
  setSlide(slide: Slide | null): void;
  sweep: Sweep | null;
  setSweep(sweep: Sweep | null): void;
}

export const useTabSwipe = create<TabSwipeState>()(set => ({
  around: null,
  setAround: around => set({ around }),
  slide: null,
  setSlide: slide => set({ slide }),
  sweep: null,
  setSweep: sweep => set({ sweep }),
}));

/** How far the thumb has pulled, 0 to 1: the first colour comes in from the rim with it. */
export const sweepAlong = makeMutable(0);

type Progress = Parameters<
  NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']>
>[0]['current']['progress'];

/**
 * How a tab's page comes and goes. The navigator runs each page from -1 or 1 to 0 by its own order
 * of the tabs, not the dial's, so both ends stand for the side the swipe chose. A tab chosen on the
 * dial keeps the fade, and so does a swipe with Reduce Motion, only quicker.
 */
export function tabMotion(
  slide: Slide | null,
  tab: string,
  width: number,
  still: boolean,
): BottomTabNavigationOptions {
  if (!slide || (tab !== slide.from && tab !== slide.to)) return TAB_FADE;
  if (still)
    return {
      ...TAB_FADE,
      transitionSpec: {
        animation: 'timing',
        config: { duration: duration.quick, easing: ease.out },
      },
    };
  const side = (slide.edge === 'right' ? 1 : -1) * (tab === slide.to ? 1 : -1);
  return {
    animation: 'shift',
    transitionSpec: {
      animation: 'timing',
      config: { duration: SLIDE_MS, easing: ease.out },
    },
    sceneStyleInterpolator: ({
      current,
    }: {
      current: { progress: Progress };
    }) => ({
      sceneStyle: {
        transform: [
          {
            translateX: current.progress.interpolate({
              inputRange: [-1, 0, 1],
              outputRange: [side * width, 0, side * width],
            }),
          },
        ],
      },
    }),
  };
}
