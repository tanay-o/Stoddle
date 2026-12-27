// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Changing tabs with a swipe (1.2, F19), shared by its three parts: the dial says which tabs are
 * either side and how to go there (`NavDial`), each tab's page follows the thumb and
 * slides out or in when the tab changes (`tabMove`).
 */
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import {
  ReduceMotion,
  makeMutable,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';

import { SLIDE_MS } from '../domain/edgeSwipe';
import type { Edge } from '../domain/edgeSwipe';
import { duration, ease, spring } from '../ui/motion';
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
  /** Which swipe it is (`sweepTurn`): the colours move for one swipe at a time. */
  id: number;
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

/**
 * The swipe the colours below move for now, and the last one that let go to change tabs. The colours
 * move on the UI thread and the logos are drawn by React a little later, so a face checks that they
 * are its own swipe's: another swipe can start before it goes.
 */
export const sweepTurn = makeMutable(0);
export const sweepWent = makeMutable(0);
/** The tab a swipe has just left: its page takes no more colours while it slides away. */
export const sweepLeft = makeMutable('');

/** How far the thumb has pulled, 0 to 1: the first colour comes in from the rim with it. */
export const sweepAlong = makeMutable(0);

/** How much of the old face and of the main colour is left on the button, and the new icon's size. */
export const sweepOld = makeMutable(1);
export const sweepMain = makeMutable(1);
export const sweepIcon = makeMutable(1);

export const OLD_CLOSES = {
  duration: 300,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};
export const MAIN_AFTER_MS = 130;
export const MAIN_CLOSES = {
  duration: 360,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};
/** The new icon starts this large and settles. */
export const ICON_FROM = 1.22;
/** How many of the two that end last, the main colour and the icon, are done. */
const sweepDone = makeMutable(0);

/** The colours go back out to the rim when a swipe is called off. */
export const GOES_BACK = {
  duration: duration.standard,
  easing: ease.out,
  reduceMotion: ReduceMotion.Never,
};

/** Takes a swipe's face off the button, unless another swipe's is on it by now. */
export function dropSweep(id: number): void {
  const { sweep, setSweep } = useTabSwipe.getState();
  if (sweep?.id === id) setSweep(null);
}

/** A new swipe takes the colours over, from the start. */
export function beginSweep(): void {
  'worklet';
  sweepTurn.value += 1;
  sweepAlong.value = 0;
  sweepOld.value = 1;
  sweepMain.value = 1;
  sweepIcon.value = ICON_FROM;
}

/**
 * The thumb has let go. It runs here, on the UI thread, so the colours move at once, however long
 * the new tab takes to draw. The face goes only when both the colour and the icon are done.
 */
export function closeSweep(tab: string): void {
  'worklet';
  const id = sweepTurn.value;
  sweepLeft.value = tab;
  const done = (finished?: boolean) => {
    'worklet';
    if (!finished) return;
    sweepDone.value += 1;
    if (sweepDone.value === 2) scheduleOnRN(dropSweep, id);
  };
  sweepWent.value = id;
  sweepDone.value = 0;
  sweepOld.value = withTiming(0, OLD_CLOSES);
  sweepMain.value = withDelay(
    MAIN_AFTER_MS,
    withTiming(0, MAIN_CLOSES, done),
    ReduceMotion.Never,
  );
  sweepIcon.value = withDelay(
    OLD_CLOSES.duration,
    withSpring(1, spring.pop, done),
    ReduceMotion.Never,
  );
}

/** Called off: the colour goes back out to the rim, and then the face goes. */
export function callOffSweep(): void {
  'worklet';
  const id = sweepTurn.value;
  sweepAlong.value = withTiming(0, GOES_BACK, finished => {
    if (finished) scheduleOnRN(dropSweep, id);
  });
}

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
