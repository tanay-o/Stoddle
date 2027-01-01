// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The old cover over the new one, to be peeled off (1.2; the user's design, 2026-12-27). Its lower
 * right corner is lifted already. A drag anywhere on the book takes the corner along; let go far
 * enough across, or flicked, the sheet leaves the screen the way it was going, else it lies down
 * again. A tap peels it by itself. The roll is `domain/peel`, the drawing `ui/peelShader`.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Canvas,
  Fill,
  ImageShader,
  Shader,
  Skia,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  ReduceMotion,
  cancelAnimation,
  useAnimatedReaction,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { WithTimingConfig } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BindingName } from '../../domain/bindings';
import { PEEL_MS } from '../../domain/motionValues';
import {
  LIFTED,
  comesOff,
  goneFrom,
  peelAt,
  peeled,
  pulledTo,
} from '../../domain/peel';
import type { Box } from '../../domain/bookBox';
import type { Spot } from '../../domain/peel';
import { edgeRefs, useWaitForEdges } from '../../ui/EdgeSwipe';
import { haptics } from '../../ui/haptics';
import { ease, motionTiming, spring } from '../../ui/motion';
import { decoded, painted } from '../../ui/painted';
import { PEEL_SHADER } from '../../ui/peelShader';
import { bindings, coverBack, radius, useColors } from '../../ui/theme';

const effect = Skia.RuntimeEffect.Make(PEEL_SHADER);
/** How many times the peel is felt on its way across. */
const BEATS = 8;

/** Reduce Motion is asked about here, once, not by each animation. */
const STILL_MOVES = ReduceMotion.Never;

const numbers = (colour: string) => Array.from(Skia.Color(colour));

export function PeelingCover({
  image,
  binding,
  title,
  box,
  area,
  scale,
  onPulled,
  onOff,
  onDrawn,
}: {
  /** The cover the book wears; undefined for its cloth. */
  image: string | undefined;
  binding: BindingName;
  title: string;
  /** The cover's size in the book view (`coverBox`). */
  box: Box;
  /** The screen, and the cover's top left corner on it, in points. */
  area: { width: number; height: number; x: number; y: number };
  /** How much larger than `box` the cover shows. */
  scale: number;
  /** The first pull: the cover is being opened. False when it can't be, and the sheet lies down. */
  onPulled: () => Promise<boolean>;
  /** The sheet has left the screen. */
  onOff: () => void;
  /** It can be seen: whatever stood in its place can go. */
  onDrawn: () => void;
}) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const corner: Spot = { x: box.width, y: box.height };
  const sheet = useMemo(
    () =>
      decoded(image ?? null) ??
      painted(box.width, box.height, 2, canvas =>
        canvas.drawColor(Skia.Color(bindings[binding].light)),
      ),
    [image, binding, box],
  );
  /** How far the corner is from its place, on the cover's own scale. */
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  /** It is coming off: the finger no longer has it. */
  const leaving = useSharedValue(false);

  const latest = useRef({ onPulled, onOff, onDrawn });
  latest.current = { onPulled, onOff, onDrawn };
  useEffect(() => {
    // Skia draws the frame after it is asked to.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => latest.current.onDrawn());
    });
    x.value = withTiming(
      LIFTED.x,
      motionTiming('emphasized', 'out', reduceMotion),
    );
    y.value = withTiming(
      LIFTED.y,
      motionTiming('emphasized', 'out', reduceMotion),
    );
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [x, y, reduceMotion]);

  const settle = () => {
    'worklet';
    leaving.value = false;
    x.value = withSpring(LIFTED.x, spring.glide);
    y.value = withSpring(LIFTED.y, spring.glide);
  };
  const pulled = () => {
    latest.current.onPulled().then(opened => {
      if (!opened) settle();
    });
  };
  const off = () => latest.current.onOff();
  // Made here: the kit's timings can't be asked for from the animation's own thread.
  const quick = motionTiming('quick', 'out', true);
  const letGo = reduceMotion
    ? quick
    : { duration: PEEL_MS.rest, easing: ease.in, reduceMotion: STILL_MOVES };
  const whole = reduceMotion
    ? quick
    : {
        duration: PEEL_MS.whole,
        easing: ease.inOut,
        reduceMotion: STILL_MOVES,
      };
  const free = (timing: WithTimingConfig) => {
    'worklet';
    leaving.value = true;
    const to = goneFrom(
      corner,
      { x: x.value, y: y.value },
      { x: area.width / scale, y: area.height / scale },
    );
    x.value = withTiming(to.x, timing);
    y.value = withTiming(to.y, timing, done => {
      if (done) scheduleOnRN(off);
    });
  };
  /** By itself: at a tap, or for a screen reader. */
  const peelAll = () => {
    if (leaving.value) return;
    leaving.value = true;
    latest.current.onPulled().then(opened => {
      if (opened) free(whole);
      else settle();
    });
  };

  const felt = (step: number) => haptics.hold(step);
  // It is felt coming unstuck, firmer the further it is.
  useAnimatedReaction(
    () => Math.floor(peeled(corner, { x: x.value, y: y.value }) * BEATS),
    (beat, before) => {
      if (before !== null && beat > before && beat > 1)
        scheduleOnRN(felt, beat - 2);
    },
  );

  const edges = useWaitForEdges();
  const pan = Gesture.Pan()
    .requireExternalGestureToFail(...edgeRefs(edges))
    .minDistance(6)
    .maxPointers(1)
    .onStart(() => {
      if (leaving.value) return;
      cancelAnimation(x);
      cancelAnimation(y);
      scheduleOnRN(pulled);
    })
    .onUpdate(event => {
      if (leaving.value) return;
      const to = pulledTo({
        x: event.translationX / scale,
        y: event.translationY / scale,
      });
      x.value = to.x;
      y.value = to.y;
    })
    .onEnd(event => {
      if (leaving.value) return;
      const at = { x: x.value, y: y.value };
      const speed = { x: event.velocityX / scale, y: event.velocityY / scale };
      if (comesOff(corner, at, speed)) free(letGo);
      else settle();
    })
    .withTestId('peel');
  const tap = Gesture.Tap().runOnJS(true).onEnd(peelAll);

  const [back, spine] = useMemo(
    () => [numbers(coverBack).slice(0, 3), numbers(colors.spineShade)],
    [colors.spineShade],
  );
  const uniforms = useDerivedValue(() => {
    const peel = peelAt(corner, { x: x.value, y: y.value });
    return {
      at: [area.x, area.y],
      size: [box.width * scale, box.height * scale],
      corners: [radius.spine * scale, radius.fore * scale],
      dir: [peel.x, peel.y],
      fold: peel.fold * scale,
      roll: peel.roll * scale,
      back,
      spine,
    };
  });

  return (
    <>
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {effect ? (
          <Fill>
            <Shader source={effect} uniforms={uniforms}>
              <ImageShader
                image={sheet}
                fit="cover"
                rect={{
                  x: 0,
                  y: 0,
                  width: box.width * scale,
                  height: box.height * scale,
                }}
              />
            </Shader>
          </Fill>
        ) : null}
      </Canvas>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          testID="peeling-cover"
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${title}, peel off the old cover`}
          onAccessibilityTap={peelAll}
          style={[
            styles.touch,
            {
              left: area.x,
              top: area.y,
              width: box.width * scale,
              height: box.height * scale,
            },
          ]}
        />
      </GestureDetector>
    </>
  );
}

const styles = StyleSheet.create({ touch: { position: 'absolute' } });
