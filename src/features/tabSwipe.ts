// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Changing tabs with a swipe (1.2, F19), shared by its three parts: the dial says which tabs are
 * either side and how to go there (`NavDial`), each tab's page follows the thumb and
 * slides out or in when the tab changes (`tabMove`).
 */
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { makeMutable } from 'react-native-reanimated';
import { create } from 'zustand';

import { SLIDE_MS } from '../domain/edgeSwipe';
import type { Edge } from '../domain/edgeSwipe';
import { duration, ease } from '../ui/motion';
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

/**
 * The navigator only keeps the page that leaves on screen until the change is over. It draws
 * nothing itself: its animation can't be swapped between a fade and a slide without a page being
 * left hidden, so each page moves itself (`TabEdges`).
 */
export const TAB_SCENES = {
  animation: 'fade',
  transitionSpec: {
    animation: 'timing',
    config: { duration: SLIDE_MS, easing: ease.out },
  },
  sceneStyleInterpolator: () => ({ sceneStyle: {} }),
} as const satisfies BottomTabNavigationOptions;

/** How a tab's page comes or goes: from where, to where, and whether it fades. */
export interface TabMove {
  /** Where it starts and ends, in screen widths to the right. */
  from: number;
  to: number;
  fades: boolean;
  ms: number;
}

/**
 * A swipe slides both pages, from the side it came from. A tab chosen on the dial fades, and so
 * does a swipe with Reduce Motion, only quicker.
 */
export function tabMove(
  slide: Slide | null,
  tab: string,
  comes: boolean,
  still: boolean,
): TabMove {
  const swiped = slide !== null && tab === (comes ? slide.to : slide.from);
  if (!swiped || still)
    return {
      from: 0,
      to: 0,
      fades: true,
      ms: swiped ? duration.quick : duration.standard,
    };
  const side = slide.edge === 'right' ? 1 : -1;
  return comes
    ? { from: side, to: 0, fades: false, ms: SLIDE_MS }
    : { from: 0, to: -side, fades: false, ms: SLIDE_MS };
}
