// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The notes, tabs and strips on the page being made (1.2, F24). A new one flies in from off the
 * screen and settles. A finger moves one, and it lifts a little while held; a tap brings out what can
 * be done with it. Where each may go is `domain/stuck`.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { LEAF } from '../../domain/book3d';
import { PIECE_FLIES_MS } from '../../domain/motionValues';
import { STATIONERY_ONE, stationeryColour } from '../../domain/stationery';
import {
  NOTE_ROOM,
  STUCK_SIZE,
  gripOf,
  lies,
  movedTo,
  unwritten,
} from '../../domain/stuck';
import type { Stuck, StuckNote } from '../../domain/stuck';
import { drawNoteWriting } from '../../ui/bookPages';
import { haptics } from '../../ui/haptics';
import { PencilIcon } from '../../ui/icons';
import { ease, spring } from '../../ui/motion';
import { drawStationery } from '../../ui/stationeryScene';
import { stationeryLook } from '../../ui/stationerySkin';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';

/** How much larger one is while a finger holds it, and how it comes in: larger still, and turned. */
const LIFT = 0.07;
const COMES = { larger: 0.5, turned: 34 };

export function StuckOnPage({
  stuck,
  scale,
  fixed = false,
  arriving = null,
  onChange,
  onWrite,
}: {
  stuck: readonly Stuck[];
  /** The page's size on the screen against its own points. */
  scale: number;
  /** Nothing can be moved, while the page is written or drawn on. */
  fixed?: boolean;
  /** The one just added, which flies in. */
  arriving?: string | null;
  onChange: (stuck: Stuck[]) => void;
  onWrite: (note: StuckNote) => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const one = fixed ? undefined : stuck.find(s => s.id === chosen);
  function takeOff(id: string) {
    haptics.swipe();
    setChosen(null);
    onChange(stuck.filter(s => s.id !== id));
  }
  function write(note: StuckNote) {
    setChosen(null);
    onWrite(note);
  }
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={fixed ? 'none' : 'box-none'}
    >
      {stuck.map(s => (
        <Thing
          key={s.id}
          stuck={s}
          scale={scale}
          fixed={fixed}
          arriving={s.id === arriving}
          onHold={() => setChosen(null)}
          onChoose={() => setChosen(s.id === chosen ? null : s.id)}
          onMoved={next =>
            // What is written on it stayed here: only the place went with the finger.
            onChange(
              stuck.map(now =>
                now.id === next.id ? ({ ...now, ...next } as Stuck) : now,
              ),
            )
          }
          onWrite={() => 'x' in s && write(s)}
          onRemove={() => takeOff(s.id)}
        />
      ))}
      {one && (
        <Choices
          stuck={one}
          scale={scale}
          onWrite={'x' in one ? () => write(one) : undefined}
          onRemove={() => takeOff(one.id)}
        />
      )}
    </View>
  );
}

const nameOf = ({ item }: Stuck) =>
  `${stationeryColour(item.colour).name} ${STATIONERY_ONE[item.kind]}`;

function Thing({
  stuck,
  scale,
  fixed,
  arriving,
  onHold,
  onChoose,
  onMoved,
  onWrite,
  onRemove,
}: {
  stuck: Stuck;
  scale: number;
  fixed: boolean;
  arriving: boolean;
  onHold: () => void;
  onChoose: () => void;
  onMoved: (stuck: Stuck) => void;
  onWrite: () => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const { item } = stuck;
  const note = 'x' in stuck;
  const size = STUCK_SIZE[item.kind];
  const width = size.width * scale;
  const height = size.height * scale;
  const text = note ? stuck.text : undefined;
  const drawing = note ? stuck.drawing : undefined;
  // Where it is while a finger holds it; the page is told when it lets go. Without its writing, which
  // would be copied to the UI thread at every step.
  const now = useSharedValue<Stuck>(unwritten(stuck));
  const from = useSharedValue({ x: 0, y: 0 });
  const held = useSharedValue(0);

  const flies = arriving && !reduceMotion;
  const came = useSharedValue(flies ? 0 : 1);
  const landed = useRef(() => haptics.shelf());
  useEffect(() => {
    const land = landed.current;
    if (!arriving) return;
    if (!flies) return land();
    held.value = 1;
    came.value = withTiming(
      1,
      {
        duration: PIECE_FLIES_MS,
        easing: ease.out,
        reduceMotion: ReduceMotion.Never,
      },
      done => {
        if (!done) return;
        held.value = withSpring(0, spring.pop);
        scheduleOnRN(land);
      },
    );
  }, [arriving, flies, came, held]);

  const picture = useMemo(() => {
    const look = stationeryLook(item);
    return createPicture(
      canvas => {
        drawStationery(canvas, look, {
          x: width / 2,
          y: height / 2,
          scale: width / look.piece.width,
        });
        if (item.kind !== 'note') return;
        canvas.scale(width / NOTE_ROOM.width, height / NOTE_ROOM.height);
        drawNoteWriting(canvas, { item, text, drawing });
      },
      { width, height },
    );
  }, [item, text, drawing, width, height]);

  const pan = Gesture.Pan()
    .enabled(!fixed)
    .maxPointers(1)
    .onStart(() => {
      cancelAnimation(came);
      came.value = 1;
      from.value = gripOf(now.value);
      held.value = withSpring(1, spring.pop);
      scheduleOnRN(onHold);
    })
    .onUpdate(event => {
      now.value = movedTo(
        now.value,
        from.value.x + event.translationX / scale,
        from.value.y + event.translationY / scale,
      );
    })
    .onEnd(() => {
      scheduleOnRN(onMoved, now.value);
    })
    .onFinalize((_, moved) => {
      if (moved) held.value = withSpring(0, spring.pop);
    });
  const tap = Gesture.Tap()
    .enabled(!fixed)
    .onEnd(() => {
      scheduleOnRN(onChoose);
    });
  const place = useAnimatedStyle(() => {
    const { x, y, roll } = lies(now.value);
    const left = 1 - came.value;
    return {
      transform: [
        { translateX: x * scale - width / 2 + left * screen },
        { translateY: y * scale - height / 2 - left * LEAF.height * scale },
        { rotate: `${roll + left * COMES.turned}deg` },
        { scale: 1 + held.value * LIFT + left * COMES.larger },
      ],
    };
  });
  const name = nameOf(stuck);

  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <Animated.View
        style={[styles.thing, { width, height }, place]}
        collapsable={false}
        hitSlop={note ? 0 : 10}
        accessible
        accessibilityLabel={text ? `${name}, ${text}` : name}
        accessibilityActions={
          fixed
            ? []
            : [
                ...(note ? [{ name: 'write', label: 'Write' }] : []),
                { name: 'remove', label: 'Take off' },
              ]
        }
        onAccessibilityAction={({ nativeEvent }) =>
          nativeEvent.actionName === 'write' ? onWrite() : onRemove()
        }
      >
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Picture picture={picture} />
        </Canvas>
      </Animated.View>
    </GestureDetector>
  );
}

/** Write and Take off, clear of the thing they are for and never past the screen. */
function Choices({
  stuck,
  scale,
  onWrite,
  onRemove,
}: {
  stuck: Stuck;
  scale: number;
  onWrite?: () => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { width: screen } = useWindowDimensions();
  const [size, setSize] = useState({ width: 0, height: sizes.minTap });
  const { x, y, roll } = lies(stuck);
  const { width, height } = STUCK_SIZE[stuck.item.kind];
  const upright = Math.abs(roll) % 180 !== 0;
  const half = ((upright ? width : height) / 2) * scale;
  const over = y * scale - half - spacing.sm - size.height;
  // The page is in the middle of the screen, and this is laid out from its corner.
  const gutter = (screen - LEAF.width * scale) / 2 - spacing.md;
  const left = Math.max(
    -gutter,
    Math.min(
      LEAF.width * scale + gutter - size.width,
      x * scale - size.width / 2,
    ),
  );
  const name = nameOf(stuck);
  return (
    <View
      style={[
        styles.choices,
        { left, top: over >= 0 ? over : y * scale + half + spacing.sm },
      ]}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: layout.height })
      }
    >
      {onWrite && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Write on ${name}`}
          onPress={onWrite}
          style={[styles.choice, styles.first]}
        >
          <PencilIcon color={colors.buckram} size={sizes.menuIcon} />
          <Text style={styles.write} maxFontSizeMultiplier={1.6}>
            Write
          </Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Take off ${name}`}
        onPress={onRemove}
        style={styles.choice}
      >
        <Text style={styles.off} maxFontSizeMultiplier={1.6}>
          Take off
        </Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  thing: { position: 'absolute', left: 0, top: 0 },
  choices: {
    ...coverShadow,
    position: 'absolute',
    zIndex: 1,
    flexDirection: 'row',
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  choice: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  first: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.faint,
  },
  write: { ...type.headline, color: colors.buckram },
  off: { ...type.headline, color: colors.danger },
}));
