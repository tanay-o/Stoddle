// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The big cover under a finger: it tilts toward a finger that rests or moves a little and settles
 * back on lift. A tap shows it full size (the book view's `CoverDisplay`). A sideways swipe is left
 * to a carousel round it.
 */
import React from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { edgeRefs, useWaitForEdges } from '../../ui/EdgeSwipe';
import { spring } from '../../ui/motion';
import { holdGesture } from '../../ui/holdGesture';

/** How far a finger tilts the cover, in degrees at most. */
const MAX_TILT = 14;
const TILT_PER_POINT = 0.12;
/** Past this far sideways, a finger is turning the carousel, not tilting the cover. */
export const SWIPE_FROM = 12;

/** The cover under a finger: it tilts toward the finger and springs back; a tap runs `onTap`. */
export function TiltCover({
  onTap,
  onHold,
  label,
  tilt = true,
  onSwipeDown,
  hint = 'Shows it full size',
  children,
}: {
  onTap: () => void;
  /** It was held: its book's Edit menu opens. */
  onHold?: () => void;
  label: string;
  /** Off, the cover only takes taps: the tilt belongs to the full-size cover (2026-11-23). */
  tilt?: boolean;
  /** A drag that ends this far down: the full-size cover goes back. */
  onSwipeDown?: () => void;
  hint?: string;
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  const clamp = (v: number) => {
    'worklet';
    return Math.max(-MAX_TILT, Math.min(MAX_TILT, v));
  };

  const edges = useWaitForEdges();
  const pan = Gesture.Pan()
    .requireExternalGestureToFail(...edgeRefs(edges))
    .enabled(tilt && !reduceMotion)
    .minDistance(4)
    .failOffsetX(onSwipeDown ? [-1000, 1000] : [-SWIPE_FROM, SWIPE_FROM])
    .onUpdate(event => {
      tiltY.value = clamp(event.translationX * TILT_PER_POINT);
      tiltX.value = clamp(-event.translationY * TILT_PER_POINT);
    })
    .onEnd(event => {
      if (onSwipeDown && (event.translationY > 80 || event.velocityY > 800))
        scheduleOnRN(onSwipeDown);
    })
    .onFinalize(() => {
      tiltX.value = withSpring(0, spring.glide);
      tiltY.value = withSpring(0, spring.glide);
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd(() => onTap());

  const held = holdGesture(() => onHold?.());

  const style = useAnimatedStyle(() => ({
    transform: [
      { perspective: 700 },
      { rotateX: `${tiltX.value}deg` },
      { rotateY: `${tiltY.value}deg` },
    ],
  }));

  return (
    <GestureDetector
      gesture={
        onHold ? Gesture.Exclusive(pan, held, tap) : Gesture.Exclusive(pan, tap)
      }
    >
      <Animated.View
        style={style}
        accessible
        accessibilityRole="imagebutton"
        accessibilityLabel={`${label}, cover`}
        accessibilityHint={hint}
        onAccessibilityTap={onTap}
        accessibilityActions={
          onHold ? [{ name: 'longpress', label: 'Actions' }] : undefined
        }
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'longpress') onHold?.();
        }}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
