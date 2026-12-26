// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One row of covers drifting across the Importing page (1.1, user's design 2026-12-20). Covers
 * come in at one edge, evenly spaced, each once it is on the phone, and leave at the other; where
 * there is none to show yet the mist behind shows through. A few views are used in turn: one that
 * has left goes back to the start and takes the next cover while it is still out of sight, so
 * nothing jumps however many come. They always lie flat, and a drag takes the row back to the books
 * that have passed, never on to ones still to come (user's request 2026-12-27). The drift and the
 * drag run on the UI thread. Reduce Motion: they stand still.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withDecay,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { draggedTo, nextCover } from '../../domain/coverStream';
import type { BookTab } from '../../domain/bookTabs';
import { CoverTabs } from '../../ui/CoverTabs';
import { makeStyles, opacity, radius, spacing } from '../../ui/theme';

/** Points a second: faster since 1.2 (user's request 2026-12-26; was 26). */
const SPEED = 40;
/** How long a row let go of stands before it goes on. */
const REST_MS = 1000;
/** Sideways this far and it is a drag. */
const DRAG_START = 8;
/** The longest step one frame takes, so a stutter slows the row instead of making it skip. */
const MAX_FRAME_MS = 50;
/** Room for the stickers round two covers, so nothing touches (user's request 2026-12-26). */
export const COVER_GAP = 44;
const GAP = COVER_GAP;

export function CoverRow({
  ids,
  covers,
  tabs = NO_TABS,
  direction,
  moving,
  still,
  away,
  width,
  coverWidth,
  coverHeight,
}: {
  /** The row's books whose covers are here. */
  ids: readonly string[];
  covers: Readonly<Record<string, string>>;
  /** What sticks out of each, as on Shelf. */
  tabs?: Readonly<Record<string, readonly BookTab[]>>;
  direction: 'right' | 'left';
  /** False until a few covers are in. */
  moving: boolean;
  /** Reduce Motion. */
  still: boolean;
  /** 0 while it drifts, to 1 when the whole row has run on off its edge. */
  away: SharedValue<number>;
  /** The screen's. */
  width: number;
  coverWidth: number;
  coverHeight: number;
}) {
  const styles = useStyles();
  const step = coverWidth + GAP;
  /** Enough views to cover the screen, one coming in and one spare out of sight. */
  const count = Math.ceil((width + coverWidth + GAP) / step) + 1;
  const travelled = useSharedValue(0);
  /** As far as it has come: nothing past this has a book yet. */
  const furthest = useSharedValue(0);
  /** Under a finger, or gliding after one, and then how long it still stands. */
  const held = useSharedValue(false);
  const rest = useSharedValue(0);
  const grabbed = useSharedValue(0);
  const [slots, setSlots] = useState<(string | null)[]>([]);
  const shown = useRef<(string | null)[]>([]);
  const latest = useRef(ids);
  latest.current = ids;

  const clock = useFrameCallback(frame => {
    'worklet';
    const ms = Math.min(frame.timeSincePreviousFrame ?? 0, MAX_FRAME_MS);
    if (held.value) return;
    if (rest.value > 0) {
      rest.value -= ms;
      return;
    }
    travelled.value += (SPEED * ms) / 1000;
    furthest.value = Math.max(furthest.value, travelled.value);
  }, false);
  useEffect(() => {
    clock.setActive(moving && !still);
    return () => clock.setActive(false);
  }, [clock, moving, still]);

  /** The place coming in at the edge is number `at`: choose its cover. */
  const comeIn = useCallback(
    (at: number) => {
      while (shown.current.length <= at)
        shown.current.push(nextCover(latest.current, shown.current, count));
      const from = Math.max(0, at - count + 1);
      const next: (string | null)[] = Array(count).fill(null);
      for (let i = from; i <= at; i++) next[i % count] = shown.current[i];
      setSlots(next);
    },
    [count],
  );
  useAnimatedReaction(
    () => (moving ? Math.floor(travelled.value / step) : -1),
    (at, before) => {
      if (at >= 0 && at !== before) scheduleOnRN(comeIn, at);
    },
    [moving, step, comeIn],
  );

  const sign = direction === 'right' ? 1 : -1;
  const letGo = () => {
    'worklet';
    held.value = false;
    rest.value = REST_MS;
  };
  const drag = usePanGesture({
    testID: `cover-row-${direction}`,
    enabled: moving && !still,
    activeOffsetX: [-DRAG_START, DRAG_START],
    onActivate: event => {
      'worklet';
      cancelAnimation(travelled);
      held.value = true;
      grabbed.value = travelled.value - sign * event.translationX;
    },
    onUpdate: event => {
      'worklet';
      travelled.value = draggedTo(
        grabbed.value,
        sign * event.translationX,
        width,
        furthest.value,
      );
    },
    onDeactivate: event => {
      'worklet';
      travelled.value = withDecay(
        {
          velocity: sign * event.velocityX,
          clamp: [Math.min(width, furthest.value), furthest.value],
        },
        done => {
          // Caught again on its way: the finger has it.
          if (done) letGo();
        },
      );
    },
  });

  const box = { width: coverWidth, height: coverHeight };
  if (still)
    return (
      <View style={[styles.row, styles.still, { height: coverHeight }]}>
        {moving &&
          ids
            .slice(0, Math.ceil(width / step))
            .map(id => (
              <Cover key={id} image={covers[id]} tabs={tabs[id]} box={box} />
            ))}
      </View>
    );
  return (
    <GestureDetector gesture={drag}>
      <View style={[styles.row, { height: coverHeight }]}>
        {Array.from({ length: count }, (_, place) => {
          const id = slots[place];
          return (
            <Place
              key={place}
              place={place}
              count={count}
              step={step}
              travelled={travelled}
              start={direction === 'right' ? -step : width + GAP}
              sign={sign}
              away={away}
              width={width}
              coverWidth={coverWidth}
            >
              {id && covers[id] ? (
                <Cover image={covers[id]} tabs={tabs[id]} box={box} />
              ) : null}
            </Place>
          );
        })}
      </View>
    </GestureDetector>
  );
}

function Place({
  place,
  count,
  step,
  travelled,
  start,
  sign,
  away,
  width,
  coverWidth,
  children,
}: {
  place: number;
  count: number;
  step: number;
  travelled: SharedValue<number>;
  start: number;
  sign: 1 | -1;
  away: SharedValue<number>;
  width: number;
  coverWidth: number;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => {
    const at = Math.floor(travelled.value / step);
    // How many places ago this one came in.
    const ago = (((at - place) % count) + count) % count;
    const gone = travelled.value - (at - ago) * step;
    const x =
      start + sign * (gone + away.value * (width + coverWidth + 2 * GAP));
    return { transform: [{ translateX: x }] };
  });
  return (
    <Animated.View testID="cover-place" style={[styles.place, style]}>
      {children}
    </Animated.View>
  );
}

const NO_TABS = {};

function Cover({
  image,
  tabs,
  box,
}: {
  image: string;
  tabs?: readonly BookTab[];
  box: { width: number; height: number };
}) {
  const styles = useStyles();
  return (
    <View testID="drifting-cover">
      {tabs ? <CoverTabs tabs={tabs} {...box} /> : null}
      <View style={[styles.cover, box]}>
        <Image
          source={{ uri: image }}
          style={box}
          resizeMode="cover"
          fadeDuration={0}
        />
        <View style={styles.dim} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  row: { overflow: 'visible' },
  still: {
    flexDirection: 'row',
    gap: GAP,
    paddingHorizontal: spacing.md,
  },
  place: { position: 'absolute', left: 0, top: 0 },
  cover: {
    borderTopLeftRadius: radius.spine,
    borderBottomLeftRadius: radius.spine,
    borderTopRightRadius: radius.fore,
    borderBottomRightRadius: radius.fore,
    overflow: 'hidden',
  },
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.dim,
    opacity: opacity.coverDim,
  },
}));
