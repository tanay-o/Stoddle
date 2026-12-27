// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reader's book in setup (1.2): it comes in from the right edge, turning in 3D to rest, and goes
 * off the left one turning on. It never fades or pops: it waits out of sight until it is drawn, and
 * the page moves on once it is gone. Without a cover, or where it can't be drawn, the flat book
 * makes the same way. A knock is felt as it lands. Reduce Motion: it fades, with no knock.
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { bindingForTitle } from '../../domain/bindings';
import { BOOK } from '../../domain/book3d';
import { Book3D } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { haptics } from '../../ui/haptics';
import { duration, ease } from '../../ui/motion';

const IN_MS = 900;
export const OUT_MS = 460;
/** Degrees it turns on its way in, and on its way out. */
const TURN_IN = 300;
const TURN_OUT = 200;
/** A book that can't be drawn in 3D comes in flat after this long. */
const FLAT_AFTER_MS = 700;

export function FlyingBook({
  title,
  author,
  pages,
  front,
  spine = null,
  back = null,
  seed,
  here,
  onGone,
}: {
  title: string;
  author: string;
  pages: number;
  front: string | null;
  spine?: string | null;
  back?: string | null;
  seed: string;
  /** False sends it off; `onGone` follows once it is out of sight. */
  here: boolean;
  onGone: () => void;
}) {
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  /** 1 off the right edge, 0 in place, -1 off the left one. */
  const at = useSharedValue(1);
  const turn = useSharedValue(BOOK.rest + TURN_IN);
  const came = useRef(false);
  const gone = useRef(onGone);
  gone.current = onGone;

  const come = useCallback(() => {
    if (came.current) return;
    came.current = true;
    const move = {
      duration: still ? duration.standard : IN_MS,
      easing: ease.out,
    };
    if (still) turn.value = BOOK.rest;
    else turn.value = withTiming(BOOK.rest, move);
    at.value = withTiming(0, move, done => {
      // Sent off before it got here: nothing lands.
      if (done && !still) scheduleOnRN(haptics.landed);
    });
  }, [at, turn, still]);

  useEffect(() => {
    if (!here) return undefined;
    if (!front) {
      come();
      return undefined;
    }
    const flat = setTimeout(come, FLAT_AFTER_MS);
    return () => clearTimeout(flat);
  }, [here, front, come]);

  useEffect(() => {
    if (here) return undefined;
    const ms = still ? duration.quick : OUT_MS;
    const move = { duration: ms, easing: ease.in };
    if (!still) turn.value = withTiming(turn.value - TURN_OUT, move);
    at.value = withTiming(-1, move);
    const done = setTimeout(() => gone.current(), ms + 20);
    return () => clearTimeout(done);
  }, [here, still, at, turn]);

  // Far enough that its shadow and the corner nearest the reader are out too.
  const far = width / 2 + BOOK.width;
  const style = useAnimatedStyle(() =>
    still
      ? { opacity: 1 - Math.abs(at.value) }
      : { transform: [{ translateX: at.value * far }] },
  );
  const flat = (
    <BookCover
      binding={bindingForTitle(title)}
      size="large"
      title={title}
      image={front ?? undefined}
    />
  );
  return (
    <Animated.View
      style={[styles.stage, style]}
      pointerEvents={here ? 'auto' : 'none'}
      testID="flying-book"
    >
      {front ? (
        <Book3D
          title={title}
          author={author}
          front={front}
          spine={spine}
          back={back}
          pages={pages}
          condition={null}
          seed={seed}
          turned={turn}
          onDrawn={come}
          onCover={() => {}}
        >
          {flat}
        </Book3D>
      ) : (
        flat
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
