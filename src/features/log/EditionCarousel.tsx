// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book view's big cover as a carousel of the book's editions: the cover in the middle full
 * size, its neighbours peeking smaller on a curve. Unlocked covers show their picture; while any
 * edition is locked, one sealed pull card sits last and opens the cover pull (0.10.0); while none
 * of the locked covers is on the phone, the dotted Find more covers box sits there (2026-12-16). A sideways swipe turns it and settles on the kit's glide with a tick per cover; the
 * cover in the middle tilts under a resting finger and comes closer when tapped. Screen readers turn
 * it from the line under it. `corner` is the round copy button (1.2) on the cover in the middle.
 */
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BindingName } from '../../domain/bindings';
import { settleIndex } from '../../domain/shelf';
import type { CarouselItem, Tier } from '../../domain/unlocks';
import { carouselCaption } from '../../domain/unlocks';
import { useWaitForEdges } from '../../ui/EdgeSwipe';
import { BookCover } from '../../ui/BookCover';
import { haptics } from '../../ui/haptics';
import { motionTiming, spring } from '../../ui/motion';
import { makeStyles, spacing } from '../../ui/theme';
import { FindMoreCard } from './FindMoreCard';
import { CARD } from './LockedCard';
import { PullCard } from './PullCard';
import { SWIPE_FROM, TiltCover } from './TiltCover';

/** How far apart the covers sit (with clear paper between them), and how the curve shrinks and drops them. */
const STEP = 176;
const SHRINK = 0.3;
const DROP = 14;
const REACH = 2;

const asItIs = (flat: React.ReactNode) => flat;

export function EditionCarousel({
  title,
  binding,
  items,
  startKey,
  turn = 0,
  corner,
  in3D,
  openHint,
  balance,
  onHowToEarn,
  onOpen,
  onIndex,
  onPull,
  onFind,
  finding,
  notice,
}: {
  title: string;
  binding: BindingName;
  items: CarouselItem[];
  /** The key of the item it opens on; a new key later turns it there. */
  startKey: string;
  /** Counts up to turn to `startKey` again when it is the same key as before. */
  turn?: number;
  /** Sits at the corner of the cover in the middle, never of the pull card or the box. */
  corner?: React.ReactNode;
  /** Draws the cover in the middle as the book it is (1.2), from the flat one it is given. */
  in3D?: (flat: React.ReactNode) => React.ReactNode;
  /** What a tap on the middle cover does, for screen readers. */
  openHint?: string;
  /** The Bloom on hand: it decides the price lines and what the pull card says. */
  balance: number;
  /** Where the pull card's "How to earn" goes. */
  onHowToEarn: () => void;
  /** The middle cover was tapped: show it on its own, full size. */
  onOpen: () => void;
  /** The item in the middle changed. */
  onIndex: (index: number) => void;
  /** The pull card was tapped in the middle, with Bloom enough: open the cover pull. */
  onPull: () => void;
  /** The Find more covers box was tapped in the middle (2026-12-16). */
  onFind?: () => void;
  /** While this book's covers download: how far along, for the box's bar. */
  finding?: { done: number; total: number } | null;
  /** A line under the carousel about the last unlock (offline, say). */
  notice?: string | null;
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const count = items.length;
  /**
   * The card in the middle, by key, so it stays there when cards are added or move; its place is
   * worked out while rendering, so no frame shows another card there. `index` is where it was, for
   * when the card itself goes.
   */
  const [centre, setCentre] = useState(() => {
    const at = Math.max(
      0,
      items.findIndex(i => i.key === startKey),
    );
    return { key: items[at]?.key, index: at };
  });
  const found = items.findIndex(i => i.key === centre.key);
  const index =
    found >= 0 ? found : Math.max(0, Math.min(count - 1, centre.index));
  const pos = useSharedValue(index);
  const panStart = useSharedValue(0);
  /** A finger is turning it, or it is settling after one: only then does it tick by itself. */
  const fromPan = useSharedValue(false);

  /** Where the carousel last put the middle card itself (a turn), as against cards moving round it. */
  const indexRef = useRef(index);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onCentre = useCallback(
    (next: number) => {
      if (next === indexRef.current) return;
      indexRef.current = next;
      haptics.tick();
      setCentre({ key: itemsRef.current[next]?.key, index: next });
      onIndex(next);
    },
    [onIndex],
  );
  useAnimatedReaction(
    () => Math.max(0, Math.min(count - 1, Math.round(pos.value))),
    (next, previous) => {
      if (!fromPan.value || previous === null || next === previous) return;
      scheduleOnRN(onCentre, next);
    },
    [count],
  );

  /** Turns the carousel to `to`, from wherever it is. */
  const goTo = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(count - 1, to));
      onCentre(target);
      fromPan.value = false;
      pos.value = withTiming(
        target,
        motionTiming('standard', 'inOut', reduceMotion),
      );
    },
    [count, pos, reduceMotion, onCentre, fromPan],
  );

  // Cards added, unlocked or moved: the card in the middle stays in the middle, without a turn.
  // Before paint, so the curve never shows the old place against the new cards.
  useLayoutEffect(() => {
    if (found < 0 && items[index]?.key !== centre.key) {
      // The card in the middle went: whichever took its place stays.
      setCentre({ key: items[index]?.key, index });
    }
    if (index === indexRef.current) return;
    indexRef.current = index;
    cancelAnimation(pos);
    fromPan.value = false;
    pos.value = index;
    onIndex(index);
    // Only when the cards move under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, index]);

  // A new start (a token earned, say) brings that card to the middle.
  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  const firstStart = useRef(true);
  useEffect(() => {
    if (firstStart.current) {
      firstStart.current = false;
      return;
    }
    const at = itemsRef.current.findIndex(i => i.key === startKey);
    // Already in the middle: nothing turns.
    if (at >= 0 && at !== indexRef.current) goToRef.current(at);
  }, [startKey, turn]);

  const edges = useWaitForEdges();
  const pan = usePanGesture({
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
        Math.min(count - 1, panStart.value - event.translationX / STEP),
      );
    },
    onDeactivate: event => {
      'worklet';
      const target = settleIndex(
        pos.value * STEP,
        -event.velocityX,
        count,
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

  const item = items[index];
  const tier: Tier | null = item?.kind === 'cover' ? item.tier : null;
  const caption = carouselCaption(
    index,
    count,
    tier,
    items.some(i => i.kind === 'pull' || i.kind === 'find'),
  );

  const step = (by: number) => {
    goTo(index + by);
  };

  return (
    <View style={styles.box}>
      <GestureDetector gesture={pan}>
        <View style={[styles.stage, { width }]}>
          {items.map((it, i) =>
            Math.abs(i - index) > REACH + 1 ? null : (
              <Slot
                key={it.key}
                testID={`edition-${it.key}`}
                index={i}
                depth={Math.abs(i - index)}
                pos={pos}
                left={width / 2 - CARD.width / 2}
              >
                {i === index ? (
                  it.kind === 'pull' ? (
                    <PullCard
                      lockedCount={it.lockedCount}
                      balance={balance}
                      onPull={onPull}
                      onHowToEarn={onHowToEarn}
                    />
                  ) : it.kind === 'find' ? (
                    <FindMoreCard
                      toFind={it.toFind}
                      progress={finding}
                      onFind={onFind}
                    />
                  ) : (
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
                  )
                ) : (
                  <Pressable accessible={false} onPress={() => goTo(i)}>
                    {it.kind === 'pull' ? (
                      <View pointerEvents="none">
                        <PullCard lockedCount={it.lockedCount} quiet />
                      </View>
                    ) : it.kind === 'find' ? (
                      <View pointerEvents="none">
                        <FindMoreCard
                          toFind={it.toFind}
                          progress={finding}
                          quiet
                        />
                      </View>
                    ) : (
                      <BookCover
                        binding={binding}
                        size="large"
                        title={title}
                        image={it.kind === 'cover' ? it.image : undefined}
                      />
                    )}
                  </Pressable>
                )}
              </Slot>
            ),
          )}
        </View>
      </GestureDetector>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`Editions of ${title}`}
        accessibilityValue={{ text: caption.line }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => {
          if (event.nativeEvent.actionName === 'increment') step(1);
          else if (event.nativeEvent.actionName === 'decrement') step(-1);
        }}
        style={styles.caption}
      >
        <Text style={styles.line}>{caption.line}</Text>
        {caption.waiting ? (
          <Text style={styles.waiting}>{caption.waiting}</Text>
        ) : null}
        {notice ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * One place on the curve, posed by how far it is from the middle. The middle card draws on top and
 * the others further back the further out they sit (`elevation` too, which orders views on
 * Android), by the middle the render knows, so a card arriving never lands over it.
 */
function Slot({
  testID,
  index,
  depth,
  pos,
  left,
  children,
}: {
  testID: string;
  index: number;
  /** How many cards from the middle. */
  depth: number;
  pos: SharedValue<number>;
  left: number;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const layer = REACH + 2 - Math.min(depth, REACH + 1);
  const pose = useAnimatedStyle(() => {
    const d = index - pos.value;
    const near = Math.max(-REACH, Math.min(REACH, d));
    return {
      opacity: Math.abs(d) > REACH + 0.5 ? 0 : 1,
      transform: [
        { translateX: d * STEP },
        { translateY: DROP * near * near },
        { scale: 1 - SHRINK * Math.abs(near) },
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
  box: { alignItems: 'center', gap: spacing.sm },
  stage: {
    height: CARD.height + DROP * REACH * REACH,
    alignSelf: 'center',
  },
  slot: { position: 'absolute', top: 0, width: CARD.width },
  caption: { alignItems: 'center', gap: 2 },
  line: { ...type.footnote, color: colors.faded },
  waiting: { ...type.footnote, color: colors.bloom },
  hint: { ...type.footnote, color: colors.ink },
}));
