// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Swipes in from the screen's edge (1.2, F19). `useEdgeSwipe` is the gesture and `EdgeSwipeView`
 * the page that follows the thumb; `EdgeBack` is both, for a page whose left edge goes back.
 *
 * - Only touches that start in the strip at an edge reach it, so taps and scrolling there still
 *   work: it takes over once the thumb moves sideways.
 * - The page's own sideways gestures wait for it (`useWaitForEdges`), and only for those touches.
 * - A page open over another, inside it, takes the edges from the one under it.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
} from 'react-native-gesture-handler';
import type { GestureType } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { EDGE_WIDTH, PULL_MOST, follow, settles } from '../domain/edgeSwipe';
import type { Edge } from '../domain/edgeSwipe';
import { duration, ease, spring } from './motion';

/** Sideways this far and the swipe is the edge's, before a shelf or a list can take it. */
const START = 6;
/** Up or down this far first and it is a scroll. */
const FAIL_Y = 12;
/** A page still here this long after its Back settles where it was: it asked something first. */
const STAYS_MS = 1200;

type EdgePan = ReturnType<typeof usePanGesture>;

interface Around {
  /** The left and the right edge's gesture. */
  gestures: EdgePan[];
  /** Takes the edges from this page while another lies over it; returns the way to give them back. */
  cover(): () => void;
}

const EdgeContext = createContext<Around | null>(null);

export interface EdgeSwipeOptions {
  /** The edges that take a swipe now. */
  left?: boolean;
  right?: boolean;
  /** How far the page follows from each edge, in points. */
  leftMost?: number;
  rightMost?: number;
  /** Worklets: a swipe has started, and one that counts has let go. Both run before any drawing. */
  begins?: (edge: Edge) => void;
  letsGo?: (edge: Edge) => void;
  /** A worklet: it was called off, and the caller takes `leftAlong` or `rightAlong` back itself. */
  callsOff?: (edge: Edge) => void;
  /** The thumb has started a swipe. */
  onStart?: (edge: Edge) => void;
  /** It let go far or fast enough. */
  onSwipe: (edge: Edge) => void;
  /** It let go too soon, or the system took the touch away. */
  onCancel?: (edge: Edge) => void;
  /** 0 to 1 as the thumb pulls, back to 0 when called off; left where it is when it counts. */
  leftAlong?: SharedValue<number>;
  rightAlong?: SharedValue<number>;
  /** The page's own place, for a caller that moves it on. */
  pull?: SharedValue<number>;
  /**
   * After a swipe that counts: 'stay' where the thumb left it, as the page goes; 'return', as it
   * shows something else; 'caller' for a caller that moves `pull` itself.
   */
  after?: 'stay' | 'return' | 'caller';
  testID?: string;
}

export interface EdgeSwipe extends Around {
  gesture: ReturnType<typeof useCompetingGestures>;
  pull: SharedValue<number>;
}

export function useEdgeSwipe(options: EdgeSwipeOptions): EdgeSwipe {
  const {
    left = false,
    right = false,
    leftMost = PULL_MOST,
    rightMost = PULL_MOST,
    after = 'stay',
    begins,
    letsGo,
    callsOff,
    testID = 'edge',
  } = options;
  const [covers, setCovers] = useState(0);
  const cover = useCallback(() => {
    setCovers(n => n + 1);
    return () => setCovers(n => n - 1);
  }, []);
  const under = useContext(EdgeContext)?.cover;
  useEffect(() => under?.(), [under]);

  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const ownPull = useSharedValue(0);
  const ownAlong = useSharedValue(0);
  const pull = options.pull ?? ownPull;

  const latest = useRef(options);
  latest.current = options;
  const started = useCallback(
    (edge: Edge) => latest.current.onStart?.(edge),
    [],
  );
  const ended = useCallback((edge: Edge, counts: boolean) => {
    if (counts) latest.current.onSwipe(edge);
    else latest.current.onCancel?.(edge);
  }, []);

  const shared = {
    width,
    still,
    pull,
    after,
    begins,
    letsGo,
    callsOff,
    started,
    ended,
    testID,
  };
  const fromLeft = useEdge({
    ...shared,
    edge: 'left',
    enabled: left && covers === 0,
    most: leftMost,
    along: options.leftAlong ?? ownAlong,
  });
  const fromRight = useEdge({
    ...shared,
    edge: 'right',
    enabled: right && covers === 0,
    most: rightMost,
    along: options.rightAlong ?? ownAlong,
  });
  const gesture = useCompetingGestures(fromLeft, fromRight);
  return { gesture, gestures: [fromLeft, fromRight], cover, pull };
}

function useEdge({
  edge,
  enabled,
  most,
  width,
  still,
  pull,
  along,
  after,
  begins,
  letsGo,
  callsOff,
  started,
  ended,
  testID,
}: {
  edge: Edge;
  enabled: boolean;
  most: number;
  width: number;
  still: boolean;
  pull: SharedValue<number>;
  along: SharedValue<number>;
  after: 'stay' | 'return' | 'caller';
  begins?: (edge: Edge) => void;
  letsGo?: (edge: Edge) => void;
  callsOff?: (edge: Edge) => void;
  started: (edge: Edge) => void;
  ended: (edge: Edge, counts: boolean) => void;
  testID: string;
}): EdgePan {
  const inward = edge === 'left' ? 1 : -1;
  return usePanGesture({
    testID: `${testID}-${edge}`,
    enabled,
    maxPointers: 1,
    hitSlop:
      edge === 'left'
        ? { left: 0, width: EDGE_WIDTH }
        : { right: 0, width: EDGE_WIDTH },
    activeOffsetX: inward * START,
    failOffsetX: -inward * START,
    failOffsetY: [-FAIL_Y, FAIL_Y],
    onActivate: () => {
      'worklet';
      begins?.(edge);
      scheduleOnRN(started, edge);
    },
    onUpdate: event => {
      'worklet';
      if (still) return;
      const x = follow(event.translationX, edge, most);
      pull.value = x;
      along.value = Math.abs(x) / most;
    },
    onDeactivate: event => {
      'worklet';
      const counts =
        !event.canceled &&
        settles({
          edge,
          moved: event.translationX,
          speed: event.velocityX,
          width,
        });
      const back = { duration: duration.standard, easing: ease.out };
      if (counts) letsGo?.(edge);
      if (!counts) {
        pull.value = withSpring(0, spring.pop);
        if (callsOff) callsOff(edge);
        else along.value = withTiming(0, back);
      } else if (after === 'return') pull.value = withTiming(0, back);
      else if (after === 'stay')
        pull.value = withDelay(
          STAYS_MS,
          withTiming(0, back),
          ReduceMotion.Never,
        );
      scheduleOnRN(ended, edge, counts);
    },
  });
}

/** The page a swipe from the edge moves. It takes what a view takes. */
export function EdgeSwipeView({
  edge,
  style,
  children,
  ...view
}: { edge: EdgeSwipe } & ComponentProps<typeof Animated.View>) {
  const { gesture, gestures, cover, pull } = edge;
  const [fromLeft, fromRight] = gestures;
  const around = useMemo(
    () => ({ gestures: [fromLeft, fromRight], cover }),
    [fromLeft, fromRight, cover],
  );
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: pull.value }],
  }));
  return (
    <EdgeContext.Provider value={around}>
      <GestureDetector gesture={gesture}>
        <Animated.View {...view} collapsable={false} style={[style, moved]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </EdgeContext.Provider>
  );
}

/** A page whose left edge does what its Back does. */
export function EdgeBack({
  onBack,
  disabled = false,
  after,
  testID = 'edge-back',
  ...view
}: {
  onBack: () => void;
  /** While Back is off, such as during a restore. */
  disabled?: boolean;
  after?: 'stay' | 'return';
  /** Names its gesture too. */
  testID?: string;
} & Omit<ComponentProps<typeof Animated.View>, 'testID'>) {
  const edge = useEdgeSwipe({
    left: !disabled,
    onSwipe: onBack,
    after,
    testID,
  });
  return <EdgeSwipeView edge={edge} testID={testID} {...view} />;
}

/** The edges' gestures round a page, for its own sideways ones to wait for: `requireToFail`. */
export function useWaitForEdges(): EdgePan[] {
  return useContext(EdgeContext)?.gestures ?? NONE;
}
const NONE: EdgePan[] = [];

/** The same for a gesture built with `Gesture.Pan()`, which takes refs: spread them in. */
export function edgeRefs(
  gestures: EdgePan[],
): React.RefObject<GestureType | undefined>[] {
  // Only the tag is read from a ref, and both kinds of gesture have one.
  return gestures.map(gesture => ({
    current: gesture as unknown as GestureType,
  }));
}
