// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One row of covers drifting across the Importing page (1.1, user's design 2026-12-20). Covers
 * come in at one edge, evenly spaced, each once it is on the phone, and leave at the other; where
 * there is none to show yet the mist behind shows through. A few views are used in turn: one that
 * has left goes back to the start and takes the next cover while it is still out of sight, so
 * nothing jumps however many come. They always lie flat, and a touch does nothing (user's request
 * 2026-12-27). The drift runs on the UI thread. Reduce Motion: they stand still.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { coverShape, fitBox } from '../../domain/bookBox';
import { nextCover } from '../../domain/coverStream';
import type { BookTab } from '../../domain/bookTabs';
import { pictureShape } from '../../domain/pictureShape';
import { CoverTabs } from '../../ui/CoverTabs';
import { makeStyles, opacity, radius, spacing } from '../../ui/theme';

/** Points a second: faster since 1.2 (user's request 2026-12-26; was 26). */
const SPEED = 40;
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

  const sign = direction === 'right' ? 1 : -1;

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
  // Whole in its place: each place is as wide as the next.
  const own = useMemo(
    () => fitBox(box, coverShape(null, pictureShape(image))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [image, box.width, box.height],
  );
  return (
    <View testID="drifting-cover" style={[box, styles.whole]}>
      <View style={own}>
        {tabs ? <CoverTabs tabs={tabs} {...own} /> : null}
        <View style={[styles.cover, own]}>
          <Image
            source={{ uri: image }}
            style={own}
            resizeMode="cover"
            fadeDuration={0}
          />
          <View style={styles.dim} />
        </View>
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
  whole: { alignItems: 'center', justifyContent: 'center' },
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
