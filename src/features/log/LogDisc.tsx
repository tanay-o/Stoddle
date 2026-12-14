// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Log reading disc (1.0.0): a wide disc at the bottom of the page with only its top slice
 * showing, grown out of the nav dial. Its outer ring is the page you reached, its inner ring the
 * minutes; the timer turns the minutes while it runs. A small drag turns a ring a stop at a time;
 * held further out, it keeps turning on its own, faster the further out, until the thumb comes
 * back (`domain/disc`). Higher numbers sit to the left and holding to the right goes forward, so
 * the numbers move the way the thumb does.
 * The rings are two tints of the accent. Under them, following their curve: Look up and Quote on
 * the left, the timer's round hub in the middle, Note and Done on the right. Screen readers get
 * each ring as an adjustable control.
 */
import React, { useCallback, useContext, useEffect, useRef } from 'react';
import type { ComponentType } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { AccessibilityActionEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import {
  DISC,
  arcDrop,
  clampStop,
  discBand,
  discRadius,
  discSideSlots,
  followStops,
  hapticAllowed,
  rimMark,
  rimStrip,
  shuttleRate,
  stepFeel,
} from '../../domain/disc';
import { MAX_SESSION_MINUTES } from '../../domain/minuteOptions';
import { formatDuration } from '../../ui/format';
import { haptics } from '../../ui/haptics';
import {
  CheckIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  QuoteIcon,
  SearchIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { useWalkthroughTarget } from '../walkthrough/targets';
import {
  discRings,
  makeStyles,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';

export interface LogDiscProps {
  page: number;
  startPage: number;
  totalPages: number;
  /** Shown while the timer has measured nothing. */
  minutes: number;
  /** The timer on this book. */
  clock: { elapsedMs: number; running: boolean } | null;
  /** The timer's button; none when editing an old session. */
  hub: 'start' | 'pause' | 'resume' | null;
  canDone: boolean;
  busy: boolean;
  onPage(page: number): void;
  /** A hand turn of the minutes; the page asks first when the timer has time. */
  onMinutes(minutes: number): void;
  onHub(): void;
  /** "of 310" tapped: change the book's page count. */
  onTotal(): void;
  /** The page number tapped: type it. */
  onTypePage(): void;
  /** The minutes tapped: type them. */
  onTypeMinutes(): void;
  onLookUp(): void;
  onQuote(): void;
  onNote(): void;
  onDone(): void;
}

/** How long a turn of one stop takes to settle on screen. */
const SETTLE_MS = 90;
/** With Reduce Motion, a held ring steps once per beat instead of speeding up. */
const REDUCED_BEAT_MS = 250;
const TEN = 10;
/** Stops each side of the middle left without a number: the readout is there. */
const READOUT_STOPS = 4;
/** The rims' radii in from the disc's edge, to the middle of each row. */
const PAGES_IN = DISC.rows.pages / 2;
const MINUTES_TOP = DISC.rows.pages + DISC.rows.gap;
const MINUTES_IN = MINUTES_TOP + DISC.rows.minutes / 2;
const RINGS_HEIGHT = MINUTES_TOP + DISC.rows.minutes;

/** The slice's height on this phone, with the safe area under it. */
export function useDiscBand(): number {
  const { height } = useWindowDimensions();
  return discBand(height, useContext(SafeAreaInsetsContext)?.bottom ?? 0);
}

export function LogDisc(props: LogDiscProps) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const band = useDiscBand();
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const radius = discRadius(width);
  const { slot, inner, outer } = discSideSlots(width);
  /** A side button sits as far down as the rings have curved where it is. */
  const dropped = (dx: number) => ({
    width: slot,
    marginTop:
      (discRings.hub - sizes.minTap) / 2 + arcDrop(dx, radius - RINGS_HEIGHT),
  });
  const { page, startPage, totalPages, minutes, clock, hub, canDone, busy } =
    props;
  const shownMinutes = clock ? Math.floor(clock.elapsedMs / 60_000) : minutes;
  const ringsTarget = useWalkthroughTarget('disc.rings');

  return (
    <View
      ref={ringsTarget.ref}
      onLayout={ringsTarget.onLayout}
      style={[styles.disc, { height: band }]}
      testID="log-disc"
    >
      <Svg width={width} height={band} style={styles.fill} pointerEvents="none">
        <Circle
          cx={width / 2}
          cy={radius}
          r={radius}
          fill={colors.leaf}
          stroke={colors.rule}
          strokeWidth={1}
        />
        <Band
          cx={width / 2}
          cy={radius}
          outer={radius}
          height={DISC.rows.pages}
          opacity={discRings.pagesTint}
        />
        <Band
          cx={width / 2}
          cy={radius}
          outer={radius - MINUTES_TOP}
          height={DISC.rows.minutes}
          opacity={discRings.minutesTint}
        />
      </Svg>

      <Ring
        testID="page-reached"
        label={`Page you reached, ${page} of ${totalPages}`}
        value={page}
        min={startPage}
        max={totalPages}
        top={0}
        height={DISC.rows.pages}
        radius={radius - PAGES_IN}
        width={width}
        onChange={props.onPage}
      >
        {/* The numbers in reach of the thumb: tap to type, or drag from them to turn the ring. */}
        <View
          style={[styles.readout, { height: DISC.rows.pages }]}
          pointerEvents="box-none"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Type the page, ${page}`}
            hitSlop={8}
            onPress={props.onTypePage}
            style={styles.readoutTap}
          >
            <Text style={styles.page} maxFontSizeMultiplier={1.4}>
              {page}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Total pages, ${totalPages}`}
            accessibilityHint="Double-tap to change the book's page count"
            hitSlop={8}
            onPress={props.onTotal}
            style={styles.readoutTap}
          >
            <Text style={styles.of} maxFontSizeMultiplier={1.4}>
              of {totalPages}
            </Text>
          </Pressable>
        </View>
      </Ring>
      <Ring
        testID="minutes"
        label={`Minutes, ${shownMinutes}`}
        value={shownMinutes}
        min={1}
        max={MAX_SESSION_MINUTES}
        top={MINUTES_TOP}
        height={DISC.rows.minutes}
        radius={radius - MINUTES_IN}
        width={width}
        onChange={props.onMinutes}
      >
        <View
          style={[styles.readout, { height: DISC.rows.minutes }]}
          pointerEvents="box-none"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              clock
                ? `Timer ${formatDuration(clock.elapsedMs)}${
                    clock.running ? '' : ', paused'
                  }`
                : `Type the minutes, ${minutes}`
            }
            hitSlop={8}
            onPress={props.onTypeMinutes}
            style={styles.readoutTap}
          >
            <Text style={styles.minutes} maxFontSizeMultiplier={1.4}>
              {clock ? formatDuration(clock.elapsedMs) : `${minutes} min`}
            </Text>
          </Pressable>
        </View>
      </Ring>

      {/* Held from the bottom, so a band capped on a short screen eats the lift, not the buttons. */}
      <View style={[styles.gems, { bottom: Math.max(bottomInset, 8) }]}>
        <View style={[styles.slot, dropped(outer)]}>
          <Gem
            label="Look up a word"
            Icon={SearchIcon}
            onPress={props.onLookUp}
          />
        </View>
        <View style={[styles.slot, dropped(inner)]}>
          <Gem label="Add a quote" Icon={QuoteIcon} onPress={props.onQuote} />
        </View>
        <Hub state={hub} onPress={props.onHub} />
        <View style={[styles.slot, dropped(inner)]}>
          <Gem label="Add a note" Icon={PencilIcon} onPress={props.onNote} />
        </View>
        <View style={[styles.slot, dropped(outer)]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            accessibilityState={{ disabled: !canDone, busy }}
            disabled={!canDone || busy}
            onPress={props.onDone}
            style={[styles.gem, styles.done, !canDone && styles.dim]}
          >
            {busy ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <CheckIcon color={colors.onAccent} size={sizes.dialIcon - 4} />
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** A ring's tinted band, `height` in from `outer`, with its soft shade just under it. */
function Band({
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

function Gem({
  label,
  Icon,
  onPress,
}: {
  label: string;
  Icon: ComponentType<IconProps>;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.gem, pressed && styles.pressed]}
    >
      <Icon color={colors.buckram} size={sizes.dialIcon - 4} />
    </Pressable>
  );
}

function Hub({
  state,
  onPress,
}: {
  state: LogDiscProps['hub'];
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const startTarget = useWalkthroughTarget('disc.start');
  if (state === null) return <View style={styles.hubSlot} />;
  const label =
    state === 'start'
      ? 'Start reading'
      : state === 'pause'
      ? 'Pause timer'
      : 'Resume timer';
  const Icon = state === 'pause' ? PauseIcon : PlayIcon;
  return (
    <Pressable
      ref={startTarget.ref}
      onLayout={startTarget.onLayout}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptics.tick();
        onPress();
      }}
      style={styles.hubSlot}
    >
      {({ pressed }) => (
        <>
          <View style={[styles.hub, pressed && styles.hubPressed]}>
            <Icon color={colors.onAccent} size={sizes.dialIcon - 4} />
          </View>
          {state === 'start' ? (
            <Text
              style={styles.hubText}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
            >
              Start reading
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/**
 * One ring: its ticks and numbers, the drag and hold that turn it, and the adjustable
 * control screen readers use.
 */
function Ring({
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
    transform: [{ rotate: `${turn.value}deg` }],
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
  disc: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0 },
  ring: { position: 'absolute', left: 0, right: 0 },
  fillRing: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  rim: { position: 'absolute' },
  mark: { ...type.caption, ...tabular },
  readout: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  readoutTap: { justifyContent: 'center', minHeight: 28 },
  page: { ...type.title3, ...tabular, color: colors.ink },
  of: { ...type.footnote, ...tabular, color: colors.ink },
  minutes: { ...type.subhead, ...tabular, color: colors.ink },
  gems: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: DISC.rows.gems,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: DISC.gemsPad,
  },
  slot: { alignItems: 'center' },
  gem: {
    width: sizes.minTap,
    height: sizes.minTap,
    borderRadius: sizes.minTap / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.pressed },
  done: { backgroundColor: colors.buckram },
  dim: { opacity: 0.4 },
  hubSlot: { width: DISC.hubSlot, alignItems: 'center' },
  hub: {
    width: discRings.hub,
    height: discRings.hub,
    borderRadius: discRings.hub / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.buckram,
  },
  hubPressed: { backgroundColor: colors.buckramPressed },
  hubText: { ...type.caption, color: colors.ink },
}));
