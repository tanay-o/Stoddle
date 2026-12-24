// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The notes, tabs and strips on the page being edited (1.2, F24): a finger moves one, and a tap
 * brings out the button that takes it off. Where each may go is `domain/stuck`.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { STATIONERY_ONE, stationeryColour } from '../../domain/stationery';
import { STUCK_SIZE, gripOf, lies, movedTo } from '../../domain/stuck';
import type { Stuck } from '../../domain/stuck';
import { haptics } from '../../ui/haptics';
import { PlusIcon } from '../../ui/icons';
import { drawStationery } from '../../ui/stationeryScene';
import { stationeryLook } from '../../ui/stationerySkin';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  useColors,
} from '../../ui/theme';

export function StuckOnPage({
  stuck,
  scale,
  onChange,
}: {
  stuck: readonly Stuck[];
  /** The page's size on the screen against its own points. */
  scale: number;
  onChange: (stuck: Stuck[]) => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {stuck.map(one => (
        <Thing
          key={one.id}
          stuck={one}
          scale={scale}
          chosen={one.id === chosen}
          onChoose={() => setChosen(one.id === chosen ? null : one.id)}
          onMoved={next =>
            onChange(stuck.map(s => (s.id === next.id ? next : s)))
          }
          onRemove={() => {
            haptics.swipe();
            onChange(stuck.filter(s => s.id !== one.id));
          }}
        />
      ))}
    </View>
  );
}

function Thing({
  stuck,
  scale,
  chosen,
  onChoose,
  onMoved,
  onRemove,
}: {
  stuck: Stuck;
  scale: number;
  chosen: boolean;
  onChoose: () => void;
  onMoved: (stuck: Stuck) => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { item } = stuck;
  const size = STUCK_SIZE[item.kind];
  const width = size.width * scale;
  const height = size.height * scale;
  // Where it is while a finger holds it; the page is told when it lets go.
  const now = useSharedValue<Stuck>(stuck);
  const from = useSharedValue({ x: 0, y: 0 });

  const picture = useMemo(() => {
    const look = stationeryLook(item);
    return createPicture(
      canvas =>
        drawStationery(canvas, look, {
          x: width / 2,
          y: height / 2,
          scale: width / look.piece.width,
        }),
      { width, height },
    );
  }, [item, width, height]);

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      from.value = gripOf(now.value);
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
    });
  const tap = Gesture.Tap().onEnd(() => {
    scheduleOnRN(onChoose);
  });
  const place = useAnimatedStyle(() => {
    const { x, y, roll } = lies(now.value);
    return {
      transform: [
        { translateX: x * scale - width / 2 },
        { translateY: y * scale - height / 2 },
        { rotate: `${roll}deg` },
      ],
    };
  });
  const button = useAnimatedStyle(() => {
    const { x, y } = lies(now.value);
    return {
      transform: [
        { translateX: x * scale - sizes.minTap / 2 },
        { translateY: y * scale - sizes.minTap / 2 },
      ],
    };
  });
  const name = `${stationeryColour(item.colour).name} ${
    STATIONERY_ONE[item.kind]
  }`;

  return (
    <>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <Animated.View
          style={[styles.thing, { width, height }, place]}
          collapsable={false}
          hitSlop={item.kind === 'note' ? 0 : 10}
          accessible
          accessibilityLabel={name}
          accessibilityActions={[{ name: 'remove', label: 'Take Off' }]}
          onAccessibilityAction={onRemove}
        >
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={picture} />
          </Canvas>
        </Animated.View>
      </GestureDetector>
      {chosen && (
        <Animated.View style={[styles.thing, styles.over, button]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Take Off ${name}`}
            onPress={onRemove}
            style={styles.remove}
          >
            <View style={styles.cross}>
              <PlusIcon color={colors.danger} size={sizes.rowIcon} />
            </View>
          </Pressable>
        </Animated.View>
      )}
    </>
  );
}

const useStyles = makeStyles(colors => ({
  thing: { position: 'absolute', left: 0, top: 0 },
  over: { zIndex: 1 },
  remove: {
    ...coverShadow,
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  cross: { transform: [{ rotate: '45deg' }] },
}));
