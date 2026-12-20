// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The parts of a dial (1.0.0): its tinted band and the ring of numbers that a thumb turns, used by
 * Log reading's disc (`LogDisc`) and the page scanner's (`scan/PageDial`). `useDiscRoll` (1.1)
 * rolls a whole dial up from the bottom of the screen, turning onto its number, and back down.
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { AccessibilityActionEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import {
  DISC,
  ROLL,
  clampStop,
  followStops,
  hapticAllowed,
  rimMark,
  rimStrip,
  rollTicks,
  shuttleRate,
  stepFeel,
} from '../../domain/disc';
import { haptics } from '../../ui/haptics';
import { motionTiming } from '../../ui/motion';
import { discRings, makeStyles, tabular, useColors } from '../../ui/theme';

/** How long a turn of one stop takes to settle on screen. */
const SETTLE_MS = 90;
/** With Reduce Motion, a held ring steps once per beat instead of speeding up. */
const REDUCED_BEAT_MS = 250;
const TEN = 10;
/** Stops each side of the middle left without a number: the readout is there. */
const READOUT_STOPS = 4;

/**
 * Rolls a dial in from the bottom edge, turning forward onto its number, and out the same way,
 * turning back. Ticks as it turns and a knock as it settles. With Reduce Motion it only fades.
 */
export function useDiscRoll(
  shown: boolean,
  height: number,
  {
    startsIn = false,
    onGone,
  }: { startsIn?: boolean; onGone?: () => void } = {},
) {
  const reduceMotion = useReducedMotion();
  const rolled = useSharedValue(startsIn ? 1 : 0);
  const was = useRef(startsIn);
  const gone = useRef(onGone);
  gone.current = onGone;
  const onEnd = useCallback(() => gone.current?.(), []);

  useEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    const timing = motionTiming(
      'emphasized',
      shown ? 'out' : 'in',
      reduceMotion,
    );
    rolled.value = withTiming(shown ? 1 : 0, timing, done => {
      if (done && !shown) scheduleOnRN(onEnd);
    });
    const ms = timing.duration ?? 0;
    const ticks = reduceMotion ? [] : rollTicks(ms, shown);
    const timers = ticks.map(at => setTimeout(() => haptics.dial('page'), at));
    if (shown) timers.push(setTimeout(() => haptics.dial('ten'), ms));
    return () => timers.forEach(clearTimeout);
  }, [shown, reduceMotion, rolled, onEnd]);

  const style = useAnimatedStyle(() => ({
    opacity: reduceMotion ? rolled.value : 1,
    transform: [{ translateY: reduceMotion ? 0 : (1 - rolled.value) * height }],
  }));
  /** Degrees the rings are turned, for `Ring`. */
  const spin = useDerivedValue(() =>
    reduceMotion ? 0 : (rolled.value - 1) * ROLL.degrees,
  );
  return { style, spin };
}

/** A ring's tinted band, `height` in from `outer`, with its soft shade just under it. */
export function Band({
  cx,
  cy,
  outer,
  height,
  opacity,
}: {
  cx: number;
  cy: number;
  outer: number;
  height: number;
  opacity: number;
}) {
  const colors = useColors();
  const { shade, shadeOpacities, shadeWidth } = discRings;
  return (
    <>
      <Circle
        cx={cx}
        cy={cy}
        r={outer - height / 2}
        fill="none"
        stroke={colors.buckram}
        strokeOpacity={opacity}
        strokeWidth={height}
      />
      {shadeOpacities.map((strength, i) => (
        <Circle
          key={strength}
          cx={cx}
          cy={cy}
          r={outer - height - shadeWidth * (i + 0.5)}
          fill="none"
          stroke={shade}
          strokeOpacity={strength}
          strokeWidth={shadeWidth}
        />
      ))}
    </>
  );
}

/**
 * One ring: its ticks and numbers, the drag and hold that turn it, and the adjustable
 * control screen readers use.
 */
export function Ring({
  testID,
  label,
  value,
  min,
  max,
  top,
  height,
  radius: r,
  width,
  onChange,
  spin,
  children,
}: {
  /** The ring's numbers: inside its drag, so a drag starting on them turns it too. */
  children?: React.ReactNode;
  testID: string;
  label: string;
  value: number;
  min: number;
  max: number;
  top: number;
  height: number;
  /** To the middle of the ring's row, from the disc's centre. */
  radius: number;
  width: number;
  onChange: (value: number) => void;
  /** Turns the ring further while its dial rolls in or out (`useDiscRoll`). */
  spin?: SharedValue<number>;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  /** The angle between two stops, so one stop on the rim is `stepPx` long, like the thumb's. */
  const stepDeg = ((DISC.stepPx / r) * 180) / Math.PI;

  // A value outside the ring (0 minutes in the timer's first minute) reads as its nearest stop, so a
  // touch doesn't change it.
  const held = clampStop(value, min, max);
  // The UI thread's copy of the ring while the thumb is down.
  const current = useSharedValue(held);
  /** The last value the page took, for the thumb to start from. */
  const committed = useSharedValue(held);
  const reduced = useSharedValue(reduceMotion);
  const base = useSharedValue(value);
  const dx = useSharedValue(0);
  const shuttled = useSharedValue(0);
  const active = useSharedValue(false);
  const bounds = useSharedValue({ min, max });
  const turn = useSharedValue(0);
  const lastHaptic = useRef(0);
  const shown = useRef(value);

  useEffect(() => {
    committed.value = held;
    bounds.value = { min, max };
    reduced.value = reduceMotion;
    // While the thumb is down the UI thread is ahead of the page: a late value would turn it back.
    if (!active.value) current.value = held;
  }, [
    held,
    min,
    max,
    reduceMotion,
    current,
    committed,
    bounds,
    reduced,
    active,
  ]);

  // A new value turns the rim from where the old one was.
  useEffect(() => {
    const moved = value - shown.current;
    shown.current = value;
    if (moved === 0 || reduceMotion) return;
    turn.value = -Math.max(-5, Math.min(5, moved)) * stepDeg;
    turn.value = withTiming(0, { duration: SETTLE_MS });
  }, [value, stepDeg, reduceMotion, turn]);

  const emit = useCallback(
    (next: number, rate: number) => {
      const feel = stepFeel(next, min, max);
      const now = Date.now();
      if (hapticAllowed(feel, rate, lastHaptic.current, now)) {
        lastHaptic.current = now;
        haptics.dial(feel);
      }
      onChange(next);
    },
    [min, max, onChange],
  );

  const step = useCallback(
    (by: number) => {
      const next = clampStop(held + by, min, max);
      if (next !== held) emit(next, 0);
    },
    [held, min, max, emit],
  );

  const emitRef = useRef(emit);
  emitRef.current = emit;
  const emitLatest = useCallback(
    (next: number, rate: number) => emitRef.current(next, rate),
    [],
  );

  // One loop for the ring's life, run only while a thumb is on it: a new function each render would
  // re-register it and lose a frame per step.
  const onFrame = useCallback(
    (frame: { timeSincePreviousFrame: number | null }) => {
      'worklet';
      if (!active.value) return;
      const rate = shuttleRate(dx.value);
      const dt = frame.timeSincePreviousFrame ?? 0;
      if (rate !== 0) {
        shuttled.value += reduced.value
          ? (Math.sign(rate) * dt) / REDUCED_BEAT_MS
          : (rate * dt) / 1000;
      }
      const { min: low, max: high } = bounds.value;
      const follow = followStops(dx.value);
      const wanted = base.value + follow + Math.trunc(shuttled.value);
      const next = clampStop(wanted, low, high);
      // Held against an end, the shuttle stops piling up, so turning back moves at once.
      if (next !== wanted) shuttled.value = next - base.value - follow;
      if (next !== current.value) {
        current.value = next;
        scheduleOnRN(emitLatest, next, rate);
      }
    },
    [active, dx, shuttled, reduced, bounds, base, current, emitLatest],
  );
  const frame = useFrameCallback(onFrame, false);
  const run = frame.setActive;

  const pan = usePanGesture({
    testID: `${testID}-pan`,
    activeOffsetX: [-2, 2],
    // Not from the screen's edges, where Android's gesture Back lives.
    hitSlop: { left: -DISC.edgeGutter, right: -DISC.edgeGutter },
    onActivate: () => {
      'worklet';
      base.value = current.value;
      shuttled.value = 0;
      dx.value = 0;
      active.value = true;
      scheduleOnRN(run, true);
    },
    onUpdate: event => {
      'worklet';
      dx.value = event.translationX;
    },
    onFinalize: () => {
      'worklet';
      active.value = false;
      dx.value = 0;
      shuttled.value = 0;
      // Back to what the page shows; a value still on its way sets it when it lands.
      current.value = committed.value;
      scheduleOnRN(run, false);
    },
  });

  const rimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value + (spin?.value ?? 0)}deg` }],
  }));

  const strip = rimStrip(width, r, height);
  const marks: { k: number; v: number }[] = [];
  for (let k = -strip.reach; k <= strip.reach; k++) {
    const v = value + k;
    if (v >= min && v <= max) marks.push({ k, v });
  }

  return (
    <GestureDetector gesture={pan}>
      <View testID={`${testID}-grab`} style={[styles.ring, { top, height }]}>
        <View
          testID={testID}
          style={styles.fillRing}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value }}
          accessibilityActions={[
            { name: 'increment' },
            { name: 'decrement' },
            { name: 'plus ten', label: 'Ten more' },
            { name: 'minus ten', label: 'Ten fewer' },
          ]}
          onAccessibilityAction={(event: AccessibilityActionEvent) => {
            const action = event.nativeEvent.actionName;
            if (action === 'increment') step(1);
            else if (action === 'decrement') step(-1);
            else if (action === 'plus ten') step(TEN);
            else if (action === 'minus ten') step(-TEN);
          }}
        >
          {/* Turned about the disc's centre, below the screen: an empty square that size,
              with only the marks' strip drawn at its top. */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.rim,
              {
                width: r * 2,
                height: r * 2,
                left: width / 2 - r,
                top: height / 2,
              },
              rimStyle,
            ]}
          >
            <Svg
              width={strip.width}
              height={strip.height}
              style={[styles.rim, { left: strip.left, top: strip.top }]}
            >
              {marks.map(({ k, v }) => {
                const long = v % TEN === 0;
                const mark = rimMark(k, long ? 8 : 4, r, height, strip);
                return (
                  <React.Fragment key={v}>
                    <Line
                      x1={mark.x1}
                      y1={mark.y1}
                      x2={mark.x2}
                      y2={mark.y2}
                      stroke={long ? colors.ink : colors.faded}
                      strokeWidth={long ? 1.2 : 1}
                    />
                    {v % 5 === 0 && Math.abs(k) > READOUT_STOPS ? (
                      <SvgText
                        x={mark.labelX}
                        y={mark.labelY + 4}
                        fill={colors.ink}
                        fontSize={styles.mark.fontSize}
                        fontFamily={styles.mark.fontFamily}
                        textAnchor="middle"
                        transform={`rotate(${mark.degrees}, ${mark.labelX}, ${mark.labelY})`}
                      >
                        {String(v)}
                      </SvgText>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </Svg>
          </Animated.View>
        </View>
        {children}
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((colors, type) => ({
  ring: { position: 'absolute', left: 0, right: 0 },
  fillRing: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  rim: { position: 'absolute' },
  mark: { ...type.caption, ...tabular },
}));
