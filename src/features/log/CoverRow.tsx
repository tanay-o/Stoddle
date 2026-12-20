// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One row of covers drifting across the Importing page (1.1, user's design 2026-12-20). Covers
 * come in at one edge, evenly spaced, each once it is on the phone, and leave at the other; where
 * there is none to show yet the mist behind shows through. A few views are used in turn: one that
 * has left goes back to the start and takes the next cover while it is still out of sight, so
 * nothing jumps however many come. The drift runs on the UI thread. Reduce Motion: they stand still.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { nextCover } from '../../domain/coverStream';
import { makeStyles, opacity, radius, spacing } from '../../ui/theme';

/** Points a second: slow enough to read a title as it passes (user's request). */
const SPEED = 26;
/** The longest step one frame takes, so a stutter slows the row instead of making it skip. */
const MAX_FRAME_MS = 50;
const GAP = spacing.md;

export function CoverRow({
  ids,
  covers,
  direction,
  moving,
  still,
  width,
  coverWidth,
  coverHeight,
}: {
  /** The row's books whose covers are here. */
  ids: readonly string[];
  covers: Readonly<Record<string, string>>;
  direction: 'right' | 'left';
  /** False until a few covers are in. */
  moving: boolean;
  /** Reduce Motion. */
  still: boolean;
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
  const [slots, setSlots] = useState<(string | null)[]>([]);
  const shown = useRef<(string | null)[]>([]);
  const latest = useRef(ids);
  latest.current = ids;

  const clock = useFrameCallback(frame => {
    'worklet';
    const ms = Math.min(frame.timeSincePreviousFrame ?? 0, MAX_FRAME_MS);
    travelled.value += (SPEED * ms) / 1000;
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

  const box = { width: coverWidth, height: coverHeight };
  if (still)
    return (
      <View style={[styles.row, styles.still, { height: coverHeight }]}>
        {moving &&
          ids
            .slice(0, Math.ceil(width / step))
            .map(id => <Cover key={id} image={covers[id]} box={box} />)}
      </View>
    );
  return (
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
            sign={direction === 'right' ? 1 : -1}
          >
            {id && covers[id] ? <Cover image={covers[id]} box={box} /> : null}
          </Place>
        );
      })}
    </View>
  );
}

function Place({
  place,
  count,
  step,
  travelled,
  start,
  sign,
  children,
}: {
  place: number;
  count: number;
  step: number;
  travelled: SharedValue<number>;
  start: number;
  sign: 1 | -1;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => {
    const at = Math.floor(travelled.value / step);
    // How many places ago this one came in.
    const ago = (((at - place) % count) + count) % count;
    const gone = travelled.value - (at - ago) * step;
    return { transform: [{ translateX: start + sign * gone }] };
  });
  return (
    <Animated.View style={[styles.place, style]}>{children}</Animated.View>
  );
}

function Cover({
  image,
  box,
}: {
  image: string;
  box: { width: number; height: number };
}) {
  const styles = useStyles();
  return (
    <View style={[styles.cover, box]} testID="drifting-cover">
      <Image
        source={{ uri: image }}
        style={box}
        resizeMode="cover"
        fadeDuration={0}
      />
      <View style={styles.dim} />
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
