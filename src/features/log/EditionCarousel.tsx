// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's covers in the book view (1.2; the user's design, 2026-12-27). The one it wears is in the
 * middle, the others lie in a stack on its left, and a dashed plus on its right opens one more. A
 * tap on the stack, or a swipe, opens it out into a row to turn through: the cover in the middle can
 * be put on. Turned back to the one the book wears, the others gather into the stack again.
 *
 * Everything follows one number, `pos`, the cover in the middle: at the last one, which the book
 * wears, the row is a stack; one step away it is all out. Nothing fades, and nothing moves by itself.
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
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
/** A cover in the stack, and the plus, which is as large: at most this wide, with clear paper round it. */
const SMALL = 62;
const CLEAR = 14;
/** How many covers of the stack are seen, and how each lies under the one on top. */
const SEEN = 3;
const LEAN = 5;
const UNDER = 4;

/** The room beside the middle cover, and how wide the stack and the plus are in it. */
const beside = (width: number) => {
  const room = Math.max(0, (width - CARD.width) / 2);
  return { room, small: Math.max(30, Math.min(SMALL, room - 2 * CLEAR)) };
};

/** Where the top cover of the stack lies, for one that flies to it, from the middle cover's place. */
export function stackSpot(width: number): { x: number; scale: number } {
  const { room, small } = beside(width);
  return {
    x: -(CARD.width + room) / 2,
    scale: small / CARD.width,
  };
}

const asItIs = (flat: React.ReactNode) => flat;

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
  /** Draws the cover in the middle as the book it is (1.2), from the flat one it is given. */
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

  const open = index !== last;
  const others = last === 1 ? '1 cover' : `${last} covers`;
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
                spot={stackSpot(width)}
              >
                {i === index ? (
                  <>
                    {(in3D ?? asItIs)(
                      <TiltCover
                        tilt={false}
                        onTap={onOpen}
                        label={title}
                        hint={openHint}
                      >
                        <BookCover
                          binding={binding}
                          size="large"
                          title={title}
                          image={it.kind === 'cover' ? it.image : undefined}
                        />
                      </TiltCover>,
                    )}
                    {corner}
                  </>
                ) : (
                  <Pressable
                    accessible={false}
                    onPress={() => goTo(open ? i : last - 1)}
                  >
                    <BookCover
                      binding={binding}
                      size="large"
                      title={title}
                      image={it.kind === 'cover' ? it.image : undefined}
                    />
                  </Pressable>
                )}
              </Slot>
            ),
          )}
          {last > 0 ? (
            <Animated.View
              style={[
                styles.under,
                { width: room, top: (CARD.height + tallOf(small)) / 2 },
                leftStyle,
              ]}
              accessibilityElementsHidden={open}
              importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
            >
              <Pressable
                testID="cover-stack"
                accessibilityRole="button"
                accessibilityLabel={`Your other covers, ${last}`}
                accessibilityHint="Opens them out to choose one"
                onPress={() => goTo(last - 1)}
                hitSlop={spacing.sm}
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
                { width: room, top: (CARD.height - tallOf(small)) / 2 },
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

/** A small cover as tall as its width asks for. */
const tallOf = (wide: number) => (wide * CARD.height) / CARD.width;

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
  /** Where the top of the stack lies. */
  spot: { x: number; scale: number };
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
    // How many covers lie on it in the stack.
    const over = last - 1 - index;
    const seen =
      o >= 1 ? Math.abs(d) <= REACH + 0.5 : over < SEEN || Math.abs(d) < REACH;
    const mix = (stacked: number, spread: number) =>
      stacked + (spread - stacked) * o;
    return {
      opacity: seen && (o > 0 || over < SEEN) ? 1 : 0,
      transform: [
        { translateX: mix(spot.x - over * UNDER + UNDER, row.x) },
        { translateY: mix(over * 1.5, row.y) },
        { scale: mix(spot.scale, row.scale) },
        { rotateZ: `${mix(2 - over * LEAN, 0)}deg` },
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
    left: 0,
    alignItems: 'center',
    paddingTop: spacing.sm + spacing.xs,
  },
  beside: { position: 'absolute', right: 0, alignItems: 'center' },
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
