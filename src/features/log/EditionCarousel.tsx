// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's covers in the book view (1.2; the user's design, 2026-12-27). The one it wears is in the
 * middle, the others lie small in a stack at the screen's left edge, and a dashed plus at the right
 * edge opens one more. The
 * reader's own copy is a 3D book wherever it is, and never in the stack: while the book wears another
 * cover it stands by itself at the left edge, over the stack. A
 * tap on the stack, or a swipe, opens it out into a row to turn through: the cover in the middle can
 * be put on. Turned back to the one the book wears, the others gather into the stack again.
 *
 * Everything follows one number, `pos`, the cover in the middle: at the last one, which the book
 * wears, the row is a stack; one step away it is all out. Nothing fades, and nothing moves by itself.
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BindingName } from '../../domain/bindings';
import { settleIndex } from '../../domain/shelf';
import type { CarouselItem } from '../../domain/unlocks';
import { useWaitForEdges } from '../../ui/EdgeSwipe';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import { CheckIcon } from '../../ui/icons';
import { motionTiming, spring } from '../../ui/motion';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { CARD } from './coverCard';
import { CoverPlus } from './CoverPlus';
import { SWIPE_FROM, TiltCover } from './TiltCover';

/** How far apart the covers sit in the row, and how the curve shrinks and drops them. */
const STEP = 176;
const SHRINK = 0.3;
const DROP = 14;
const REACH = 2;
/**
 * A cover in the stack, the 3D copy and the plus are all this small, whole, and stand against the
 * screen's edges, clear of the book (user-approved picture 2026-12-27).
 */
const SMALL = 44;
const EDGE = spacing.sm + spacing.xs;
/** The stack leans, so it needs a little more. */
const LEAN_ROOM = 5;
/** With both on the left, the copy stands over the stack: a label's room, and the air between. */
const LABEL = 24;
const BETWEEN = spacing.card;
/** How many covers of the stack are seen, and how each lies under the one on top. */
const SEEN = 3;
const LEAN = 5;
const UNDER = 4;

/** The covers over the labels can be tapped too, so a label reaches only down and to its sides. */
const HIT = { bottom: spacing.sm, left: EDGE, right: spacing.sm };

/** The room beside the middle cover, and how wide the stack and the plus are in it. */
const beside = (width: number) => {
  const room = Math.max(0, (width - CARD.width) / 2);
  return { room, small: Math.max(30, Math.min(SMALL, room - 2 * EDGE)) };
};

interface Spot {
  x: number;
  y: number;
  scale: number;
  roll: number;
  /** How many covers of the stack lie on it. */
  over: number;
}

/** A small cover as tall as its width asks for. */
const tallOf = (wide: number) => (wide * CARD.height) / CARD.width;

/** How far under the middle cover's own middle each stands, when there are both. */
const pairY = (small: number) => ({
  copy: -(BETWEEN / 2 + LABEL + tallOf(small) / 2),
  stack: BETWEEN / 2 + tallOf(small) / 2,
});

/**
 * Where a cover lies while the row is closed, from the middle cover's place: against the left edge
 * of the screen. `over` counts the covers of the stack on top of it. With the reader's 3D copy there
 * too (`copyBeside`), the stack is under it.
 */
export function stackSpot(width: number, copyBeside: boolean, over = 0): Spot {
  const { small } = beside(width);
  return {
    x: -width / 2 + EDGE + LEAN_ROOM + small / 2 + UNDER - over * UNDER,
    y: (copyBeside ? pairY(small).stack : 0) + over * 1.5,
    scale: small / CARD.width,
    roll: 2 - over * LEAN,
    over,
  };
}
export const copySpot = (width: number, alone: boolean): Spot => {
  const { small } = beside(width);
  return {
    x: -width / 2 + EDGE + small / 2,
    y: alone ? 0 : pairY(small).copy,
    scale: small / CARD.width,
    roll: 0,
    over: 0,
  };
};

const isCopy = (item: CarouselItem | undefined) =>
  item?.kind === 'cover' && item.copy === true;

export function EditionCarousel({
  title,
  binding,
  items,
  corner,
  in3D,
  openHint,
  canOpen,
  balance,
  onHowToEarn,
  onPlus,
  onOpen,
  onHold,
  onIndex,
  linesOf,
  onUse,
}: {
  title: string;
  binding: BindingName;
  /** The book's covers, the one it wears last (`carouselItems`). */
  items: CarouselItem[];
  /** Sits at the corner of the cover in the middle. */
  corner?: React.ReactNode;
  /** Draws the reader's own copy as the book it is (1.2), from the flat cover it is given. */
  in3D?: (flat: React.ReactNode) => React.ReactNode;
  /** What a tap on the middle cover does, for screen readers. */
  openHint?: string;
  /** The book has a cover left to open: the plus shows. */
  canOpen: boolean;
  /** The Bloom on hand. */
  balance: number;
  /** Where the plus's "How to earn" goes. */
  onHowToEarn: () => void;
  /** The plus was tapped, with Bloom enough. */
  onPlus: () => void;
  /** The middle cover was tapped: show it on its own, full size. */
  onOpen: () => void;
  /** The middle cover was held: the book's Edit menu opens. */
  onHold: () => void;
  /** The cover in the middle changed. */
  onIndex: (index: number) => void;
  /** What is said under a cover that isn't on the book: its edition, and when it was opened. */
  linesOf: (item: CarouselItem) => { name: string; opened: string };
  /** The cover in the middle is to go on the book. */
  onUse: (item: CarouselItem) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { room, small } = beside(width);
  const last = items.length - 1;
  const worn = items[last]?.key;
  /** The 3D copy stands on the left of the cover the book wears. */
  const copyBeside = last > 0 && isCopy(items[last - 1]);
  const stacked = copyBeside ? last - 1 : last;
  /** The cover in the middle by its key, so it stays there as others arrive; null for the worn one. */
  const [centre, setCentre] = useState<string | null>(null);
  const found = centre === null ? last : items.findIndex(i => i.key === centre);
  const index = found >= 0 ? found : last;
  const pos = useSharedValue(index);
  const panStart = useSharedValue(0);
  /** A finger is turning it, or it is settling after one: only then does it tick by itself. */
  const fromPan = useSharedValue(false);
  /** Holds the row out as another cover goes on, so it is seen to gather. */
  const held = useSharedValue(0);
  /** How far out the row is: 0 a stack, 1 all of it. */
  const out = useDerivedValue(() =>
    Math.max(held.value, Math.min(1, Math.max(0, last - pos.value))),
  );

  const indexRef = useRef(index);
  const wornRef = useRef(worn);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onCentre = useCallback(
    (next: number) => {
      if (next === indexRef.current) return;
      indexRef.current = next;
      haptics.tick();
      const all = itemsRef.current;
      setCentre(next === all.length - 1 ? null : all[next]?.key ?? null);
      onIndex(next);
    },
    [onIndex],
  );
  useAnimatedReaction(
    () => Math.max(0, Math.min(last, Math.round(pos.value))),
    (next, previous) => {
      if (!fromPan.value || previous === null || next === previous) return;
      scheduleOnRN(onCentre, next);
    },
    [last],
  );

  /** Turns the row to `to`, from wherever it is. */
  const goTo = (to: number) => {
    const target = Math.max(0, Math.min(last, to));
    onCentre(target);
    fromPan.value = false;
    pos.value = withTiming(
      target,
      motionTiming('emphasized', 'inOut', reduceMotion),
    );
  };

  // Before paint, so no frame shows the old place against the new covers.
  useLayoutEffect(() => {
    const changed = wornRef.current !== worn;
    wornRef.current = worn;
    // Another cover went on: it is the one in the middle, and the others gather beside it.
    const at = changed ? last : index;
    if (changed && indexRef.current !== at) {
      held.value = 1;
      held.value = withTiming(
        0,
        motionTiming('emphasized', 'inOut', reduceMotion),
      );
    }
    if (changed) setCentre(null);
    if (at === indexRef.current && !changed) return;
    cancelAnimation(pos);
    fromPan.value = false;
    pos.value = at;
    if (at === indexRef.current) return;
    indexRef.current = at;
    onIndex(at);
    // Only when the covers change under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, index]);

  const edges = useWaitForEdges();
  const pan = usePanGesture({
    enabled: last > 0,
    requireToFail: edges,
    activeOffsetX: [-SWIPE_FROM, SWIPE_FROM],
    failOffsetY: [-SWIPE_FROM, SWIPE_FROM],
    onActivate: event => {
      'worklet';
      cancelAnimation(pos);
      fromPan.value = true;
      panStart.value = pos.value + event.translationX / STEP;
    },
    onUpdate: event => {
      'worklet';
      pos.value = Math.max(
        0,
        Math.min(last, panStart.value - event.translationX / STEP),
      );
    },
    onDeactivate: event => {
      'worklet';
      const target = settleIndex(
        pos.value * STEP,
        -event.velocityX,
        last + 1,
        STEP,
      );
      pos.value = withSpring(
        target,
        { ...spring.glide, velocity: -event.velocityX / STEP },
        done => {
          if (done) fromPan.value = false;
        },
      );
    },
  });

  const copyY = copySpot(width, stacked === 0).y;
  const stackY = stackSpot(width, copyBeside).y;
  /** Right under a small cover whose middle is `y` from the large one's. */
  const labelTop = (y: number) => (CARD.height + tallOf(small)) / 2 + y;
  const open = index !== last;
  const others =
    (copyBeside ? `${stacked} more cover` : `${stacked} cover`) +
    (stacked === 1 ? '' : 's');
  /** Kept while the row gathers, so the words don't go before their place does. */
  const saidRef = useRef<CarouselItem | null>(null);
  if (open) saidRef.current = items[index]!;
  const said = saidRef.current;
  const lines = said ? linesOf(said) : null;
  const [tall, setTall] = useState(0);
  const infoStyle = useAnimatedStyle(() => ({ height: tall * out.value }));
  const leftStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -room * out.value }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: room * out.value }],
  }));

  const cover = (it: CarouselItem, tapped: boolean) => {
    const drawn = (
      <BookCover
        binding={binding}
        size="large"
        title={title}
        image={it.kind === 'cover' ? it.image : undefined}
      />
    );
    return tapped ? (
      <TiltCover
        tilt={false}
        onTap={onOpen}
        onHold={onHold}
        label={title}
        hint={openHint}
      >
        {drawn}
      </TiltCover>
    ) : (
      drawn
    );
  };

  return (
    <View style={styles.box}>
      <GestureDetector gesture={pan}>
        <View style={[styles.stage, { width }]} testID="covers">
          {items.map((it, i) =>
            Math.abs(i - index) > REACH + 1 ? null : (
              <Slot
                key={it.key}
                testID={`edition-${it.key}`}
                index={i}
                last={last}
                depth={Math.abs(i - index)}
                pos={pos}
                out={out}
                left={width / 2 - CARD.width / 2}
                spot={
                  copyBeside && i === last - 1
                    ? copySpot(width, stacked === 0)
                    : stackSpot(width, copyBeside, stacked - 1 - i)
                }
              >
                {isCopy(it) && in3D ? (
                  // The same book in every place, so it is never painted again on the way.
                  <View
                    pointerEvents={i === index ? 'auto' : 'none'}
                    accessibilityElementsHidden={i !== index}
                    importantForAccessibility={
                      i === index ? 'auto' : 'no-hide-descendants'
                    }
                  >
                    {in3D(cover(it, true))}
                  </View>
                ) : i === index ? (
                  cover(it, true)
                ) : (
                  cover(it, false)
                )}
                {i === index ? (
                  corner
                ) : (
                  <Pressable
                    accessible={false}
                    style={StyleSheet.absoluteFill}
                    onPress={() =>
                      goTo(open || i === last - 1 ? i : stacked - 1)
                    }
                  />
                )}
              </Slot>
            ),
          )}
          {copyBeside ? (
            <Animated.View
              style={[
                styles.under,
                { maxWidth: room - EDGE, top: labelTop(copyY) },
                leftStyle,
              ]}
              accessibilityElementsHidden={open}
              importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
            >
              <Pressable
                testID="cover-copy"
                accessibilityRole="button"
                accessibilityLabel="Your copy"
                accessibilityHint="Brings it to the middle"
                onPress={() => goTo(last - 1)}
                hitSlop={HIT}
              >
                <Text style={styles.copyName} maxFontSizeMultiplier={1.4}>
                  Your copy
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
          {stacked > 0 ? (
            <Animated.View
              style={[
                styles.under,
                { maxWidth: room - EDGE, top: labelTop(stackY) },
                leftStyle,
              ]}
              accessibilityElementsHidden={open}
              importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
            >
              <Pressable
                testID="cover-stack"
                accessibilityRole="button"
                accessibilityLabel={`Your other covers, ${stacked}`}
                accessibilityHint="Opens them out to choose one"
                onPress={() => goTo(stacked - 1)}
                hitSlop={HIT}
              >
                <Text style={styles.count} maxFontSizeMultiplier={1.4}>
                  {others}
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
          {canOpen ? (
            <Animated.View
              style={[
                styles.beside,
                {
                  maxWidth: room - EDGE,
                  top: (CARD.height - tallOf(small)) / 2,
                },
                rightStyle,
              ]}
              accessibilityElementsHidden={open}
              importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
            >
              <CoverPlus
                width={small}
                height={tallOf(small)}
                balance={balance}
                onPress={onPlus}
                onHowToEarn={onHowToEarn}
              />
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
      <Animated.View
        style={[styles.info, { width }, infoStyle]}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      >
        {said && lines ? (
          <View
            style={styles.infoIn}
            onLayout={({ nativeEvent: { layout } }) => setTall(layout.height)}
          >
            <View
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`Covers of ${title}`}
              accessibilityValue={{
                text: `${lines.name}. ${index + 1} of ${items.length}`,
              }}
              accessibilityActions={[
                { name: 'increment' },
                { name: 'decrement' },
              ]}
              onAccessibilityAction={event => {
                if (event.nativeEvent.actionName === 'increment')
                  goTo(index + 1);
                else if (event.nativeEvent.actionName === 'decrement')
                  goTo(index - 1);
              }}
              style={styles.lines}
            >
              <Text style={styles.name} numberOfLines={2}>
                {lines.name}
              </Text>
              <Text style={styles.count}>{lines.opened}</Text>
            </View>
            <Button
              title="Use this cover"
              icon={<CheckIcon color={colors.onAccent} size={20} />}
              onPress={() => onUse(said)}
            />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/**
 * One cover, in its place in the row or in the stack, by how far out the row is. The middle one draws
 * on top and the others further back the further off they are (`elevation` too, which orders views on
 * Android), by the middle the render knows, so a cover arriving never lands over it.
 */
function Slot({
  testID,
  index,
  last,
  depth,
  pos,
  out,
  left,
  spot,
  children,
}: {
  testID: string;
  index: number;
  last: number;
  /** How many covers from the middle. */
  depth: number;
  pos: SharedValue<number>;
  out: SharedValue<number>;
  left: number;
  /** Where it lies while the row is closed. */
  spot: Spot;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const layer = REACH + 2 - Math.min(depth, REACH + 1);
  const pose = useAnimatedStyle(() => {
    const d = index - pos.value;
    const near = Math.max(-REACH, Math.min(REACH, d));
    const row = {
      x: d * STEP,
      y: DROP * near * near,
      scale: 1 - SHRINK * Math.abs(near),
    };
    const o = index === last ? 1 : out.value;
    const { over } = spot;
    const seen =
      o >= 1 ? Math.abs(d) <= REACH + 0.5 : over < SEEN || Math.abs(d) < REACH;
    const mix = (stacked: number, spread: number) =>
      stacked + (spread - stacked) * o;
    return {
      opacity: seen && (o > 0 || over < SEEN) ? 1 : 0,
      transform: [
        { translateX: mix(spot.x, row.x) },
        { translateY: mix(spot.y, row.y) },
        { scale: mix(spot.scale, row.scale) },
        { rotateZ: `${mix(spot.roll, 0)}deg` },
      ],
    };
  });
  return (
    <Animated.View
      testID={testID}
      style={[styles.slot, { left, zIndex: layer, elevation: layer }, pose]}
    >
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  box: { alignItems: 'center' },
  stage: { height: CARD.height + spacing.md, alignSelf: 'center' },
  slot: { position: 'absolute', top: 0, width: CARD.width },
  under: {
    position: 'absolute',
    left: EDGE,
    alignItems: 'flex-start',
    paddingTop: spacing.sm,
  },
  beside: { position: 'absolute', right: EDGE, alignItems: 'flex-end' },
  copyName: { ...type.footnote, color: colors.ink },
  count: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  info: { overflow: 'hidden' },
  // Out of the flow, so it is measured whole while its place is still closed.
  infoIn: {
    position: 'absolute',
    top: 0,
    left: spacing.xl + spacing.md,
    right: spacing.xl + spacing.md,
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
    minHeight: sizes.button,
  },
  lines: { alignItems: 'center', gap: 2 },
  name: { ...type.headline, color: colors.ink, textAlign: 'center' },
}));
