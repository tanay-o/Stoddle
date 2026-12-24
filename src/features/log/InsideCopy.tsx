// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy, opened (1.2, F27; the user's design, 2026-12-24). The 3D book comes from its place to
 * the middle of the screen as its cover opens, and its pages turn: a drag, a tap on either side or
 * the buttons under it. What is on them is `domain/copyPages`. Back closes the book and puts it
 * back. Only the pages near the open one are painted, so a much borrowed book stays light. With
 * Reduce Motion nothing flies or bends: the open book and each page fade in.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BOOK, dragPages, leafTurn } from '../../domain/book3d';
import type { BookPose } from '../../domain/book3d';
import type { CopyPage } from '../../domain/copyPages';
import {
  BOOK_CLOSES,
  BOOK_OPENS,
  PAGE_TURN_MS,
} from '../../domain/motionValues';
import { BackButton } from '../../ui/BackButton';
import { drawBook, drawLeaf, leafMesh } from '../../ui/bookMesh';
import type { BookParts, Mesh } from '../../ui/bookMesh';
import {
  BACK_SCALE,
  PAGE_SCALE,
  paintBack,
  paintPage,
} from '../../ui/bookPages';
import { haptics } from '../../ui/haptics';
import { ChevronRightIcon, PlusIcon } from '../../ui/icons';
import { ease, motionTiming } from '../../ui/motion';
import {
  coverShadow,
  makeStyles,
  openBook,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import { PageTrial } from './PageTrial';

/** How far a finger goes before a page follows it, and before letting go turns it. */
const DRAG_FROM = 6;
const DRAG_TURNS = 55;
/** A finger crosses this much of the screen to turn a whole page. */
const DRAG_WIDE = 0.7;
/** A tap left of this turns back. */
const TAP_BACK = 0.4;
/** How many pages either side of the open one are painted. */
const NEAR = 2;

const timed = (ms: number) => ({
  duration: ms,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
});

export function InsideCopy({
  seed,
  pages,
  parts,
  from,
  onClosed,
}: {
  /** The book's id, so its paper is always the same. */
  seed: string;
  pages: readonly CopyPage[];
  parts: BookParts;
  /** Where the middle of the closed book is on the screen, and how it is turned. */
  from: { x: number; y: number; turn: number };
  /** It is closed and back in its place. */
  onClosed: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(0);
  // Until pages can be added (1.2, step 7a): only the text field, to try on a phone.
  const [trying, setTrying] = useState(false);
  const closing = useRef(false);
  const count = pages.length;
  const page = pages[Math.min(open, count - 1)];

  // 0 is closed in its place, 1 is open in the middle.
  const start = reduceMotion ? 1 : 0;
  const move = useSharedValue(start);
  const cover = useSharedValue(start);
  const fold = useSharedValue(1);
  const at = useSharedValue(0);
  const words = useSharedValue(1);
  const shown = useSharedValue(reduceMotion ? 0 : 1);

  const { model } = parts;
  const back = useMemo(
    () => leafMesh(model, paintBack(seed), BACK_SCALE),
    [model, seed],
  );
  const painted = useRef(new Map<number, Mesh>());
  const fronts = useMemo(() => {
    const first = Math.max(0, open - NEAR);
    const last = Math.min(count - 1, open + NEAR);
    for (const i of [...painted.current.keys()])
      if (i < first || i > last) painted.current.delete(i);
    const near: { i: number; front: Mesh }[] = [];
    for (let i = first; i <= last; i++) {
      let front = painted.current.get(i);
      if (!front) {
        front = leafMesh(model, paintPage(pages[i], seed), PAGE_SCALE);
        painted.current.set(i, front);
      }
      near.push({ i, front });
    }
    return near;
  }, [open, count, pages, model, seed]);

  const small = Math.min(
    (width / 360) * openBook.scale,
    (height * 0.62) / BOOK.height,
  );
  const pose = useDerivedValue<BookPose>(() => {
    const go = (a: number, b: number) => a + (b - a) * move.value;
    return {
      turn: go(from.turn, 0),
      tilt: go(BOOK.tilt, openBook.tilt),
      scale: go(1, small),
      x: go(from.x, width / 2 + (openBook.x * width) / 360),
      y: go(from.y, height / 2 + openBook.y),
    };
  }, [from, small, width, height]);
  const size = { width, height };

  // The front cover is over the pages until it stands upright, then under them.
  const under = useDerivedValue(() => {
    const [at3d, angle] = [pose.value, cover.value * BOOK.open];
    return createPicture(canvas => {
      'worklet';
      drawBook(
        canvas,
        parts,
        at3d,
        angle,
        angle < 90 ? ['inside', 'pages'] : ['outside', 'inside', 'pages'],
      );
    }, size);
  }, [parts, width, height]);
  const over = useDerivedValue(() => {
    const [at3d, angle] = [pose.value, cover.value * BOOK.open];
    return createPicture(canvas => {
      'worklet';
      if (angle < 90) drawBook(canvas, parts, at3d, angle, ['outside']);
    }, size);
  }, [parts, width, height]);
  const leaves = useDerivedValue(() => {
    const [at3d, angle] = [pose.value, cover.value * BOOK.open];
    const [place, folded] = [at.value, fold.value];
    return createPicture(canvas => {
      'worklet';
      const first = fronts[0].i;
      const turned = fronts.map(({ i }) => leafTurn(i, place, folded));
      // The paper under the pages that turn.
      drawLeaf(canvas, model, back, back, fronts.length, 0, angle, at3d);
      // Those on the right from the bottom up, then those turned over, the last on top.
      for (let k = fronts.length - 1; k >= 0; k--)
        if (turned[k] < 90)
          drawLeaf(
            canvas,
            model,
            fronts[k].front,
            back,
            fronts[k].i - first,
            turned[k],
            angle,
            at3d,
          );
      for (let k = 0; k < fronts.length; k++)
        if (turned[k] >= 90)
          drawLeaf(
            canvas,
            model,
            fronts[k].front,
            back,
            fronts[k].i - first,
            turned[k],
            angle,
            at3d,
          );
    }, size);
  }, [fronts, back, model, width, height]);

  const say = (next: CopyPage) =>
    AccessibilityInfo.announceForAccessibility(
      `${next.who}, ${next.sub}. ${next.spoken}`,
    );

  const first = useRef(page);
  useEffect(() => {
    if (reduceMotion)
      shown.value = withTiming(1, motionTiming('quick', 'out', true));
    else {
      move.value = withTiming(1, timed(BOOK_OPENS.move));
      cover.value = withDelay(
        BOOK_OPENS.coverAfter,
        withTiming(1, timed(BOOK_OPENS.cover)),
        ReduceMotion.Never,
      );
    }
    say(first.current);
  }, [reduceMotion, shown, move, cover]);

  function turnTo(to: number) {
    if (closing.current) return;
    const next = Math.max(0, Math.min(count - 1, to));
    if (reduceMotion) {
      at.value = next;
      words.value = 0;
      words.value = withTiming(1, motionTiming('quick', 'out', true));
    } else at.value = withTiming(next, timed(PAGE_TURN_MS));
    if (next === open) return;
    haptics.choose();
    setOpen(next);
    say(pages[next]);
  }

  function close() {
    if (closing.current) return;
    closing.current = true;
    if (reduceMotion) {
      shown.value = withTiming(0, motionTiming('quick', 'in', true), () => {
        scheduleOnRN(onClosed);
      });
      return;
    }
    fold.value = withTiming(0, timed(BOOK_CLOSES.pages));
    cover.value = withTiming(0, timed(BOOK_CLOSES.cover));
    move.value = withDelay(
      BOOK_CLOSES.moveAfter,
      withTiming(0, timed(BOOK_CLOSES.move), () => {
        scheduleOnRN(onClosed);
      }),
      ReduceMotion.Never,
    );
  }
  const closeNow = useRef(close);
  closeNow.current = close;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const across = width * DRAG_WIDE;
  const pan = Gesture.Pan()
    .activeOffsetX([-DRAG_FROM, DRAG_FROM])
    .maxPointers(1)
    .onUpdate(event => {
      if (!reduceMotion)
        at.value = dragPages(open, count, event.translationX, across);
    })
    .onEnd(event => {
      const by =
        event.translationX < -DRAG_TURNS
          ? 1
          : event.translationX > DRAG_TURNS
          ? -1
          : 0;
      scheduleOnRN(turnTo, open + by);
    });
  const tap = Gesture.Tap().onEnd(event => {
    scheduleOnRN(turnTo, open + (event.x > width * TAP_BACK ? 1 : -1));
  });

  const allStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const pageStyle = useAnimatedStyle(() => ({ opacity: move.value }));
  // What is round the book waits until it is nearly open, and is the first to go.
  const roundStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, cover.value * 4 - 3),
  }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.over, allStyle]}
      accessibilityViewIsModal
      onAccessibilityEscape={close}
      testID="inside-copy"
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.page, pageStyle]}
      />
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          style={StyleSheet.absoluteFill}
          collapsable={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={under} />
          </Canvas>
          <Animated.View
            style={[StyleSheet.absoluteFill, wordsStyle]}
            pointerEvents="none"
          >
            <Canvas style={StyleSheet.absoluteFill}>
              <Picture picture={leaves} />
            </Canvas>
          </Animated.View>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={over} />
          </Canvas>
        </View>
      </GestureDetector>

      <Animated.View style={[styles.bar, { top: insets.top }, roundStyle]}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          Inside your copy
        </Text>
        <BackButton onPress={close} />
        <View style={styles.space} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try Editing a Page"
          onPress={() => setTrying(true)}
          style={styles.turn}
        >
          <PlusIcon color={colors.buckram} size={sizes.rowIcon} />
        </Pressable>
      </Animated.View>
      <Animated.View
        style={[
          styles.foot,
          { bottom: insets.bottom + spacing.md },
          roundStyle,
        ]}
      >
        <Turn
          label="Page Before"
          back
          disabled={open === 0}
          onPress={() => turnTo(open - 1)}
        />
        <View
          style={styles.which}
          accessible
          accessibilityLabel={`${page.who}, ${page.sub}. ${page.spoken}`}
        >
          <Text style={styles.who} numberOfLines={2}>
            {page.who}
          </Text>
          <Text style={styles.sub} numberOfLines={2}>
            {page.sub}
          </Text>
        </View>
        <Turn
          label="Next Page"
          disabled={open === count - 1}
          onPress={() => turnTo(open + 1)}
        />
      </Animated.View>
      {trying && <PageTrial seed={seed} onDone={() => setTrying(false)} />}
    </Animated.View>
  );
}

function Turn({
  label,
  back = false,
  disabled,
  onPress,
}: {
  label: string;
  back?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.turn, back && styles.flip, disabled && styles.off]}
    >
      <ChevronRightIcon color={colors.buckram} size={sizes.rowIcon} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  over: { zIndex: 1 },
  page: { backgroundColor: colors.paper },
  bar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    ...type.navTitle,
    color: colors.ink,
    position: 'absolute',
    left: sizes.minTap + spacing.sm,
    right: sizes.minTap + spacing.sm,
    textAlign: 'center',
  },
  space: { flex: 1 },
  foot: {
    ...coverShadow,
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs,
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  which: { flex: 1, alignItems: 'center' },
  who: { ...type.headline, color: colors.ink, textAlign: 'center' },
  sub: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  turn: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flip: { transform: [{ rotate: '180deg' }] },
  off: { opacity: 0.3 },
}));
