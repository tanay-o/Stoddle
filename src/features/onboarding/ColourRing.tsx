// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The eight picture colours in a circle round the picture (1.2, user-approved pictures 2026-12-26).
 * The round handle is dragged round them, the picture changing as it passes each, and settles on
 * the nearest when let go. A tap on a colour does the same, and is the way for a screen reader.
 */
import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { BINDING_NAMES } from '../../domain/bindings';
import type { BindingName } from '../../domain/bindings';
import {
  angleOf,
  nearestPlace,
  ringAngle,
  shortWay,
} from '../../domain/colourRing';
import { haptics } from '../../ui/haptics';
import { spring } from '../../ui/motion';
import {
  coverShadow,
  makeStyles,
  pictureColours,
  sizes,
  spacing,
} from '../../ui/theme';

/** Sizes on a ring `WHOLE` across, handle included; a smaller screen shrinks them all alike. */
const RADIUS = 138;
const HANDLE = 58;
const HANDLE_EDGE = 4;
const DISC = 34;
const PICTURE = 172;
const WHOLE = 2 * RADIUS + HANDLE;
/** Room for the colour's name. */
const NAME = 56;
const COUNT = BINDING_NAMES.length;

export function ColourRing({
  colour,
  onPick,
  drawPicture,
}: {
  colour: BindingName;
  onPick: (colour: BindingName) => void;
  /** The picture in the middle, at this size. */
  drawPicture: (size: number) => ReactNode;
}) {
  const styles = useStyles();
  const [room, setRoom] = useState({ width: WHOLE, height: WHOLE + NAME });
  const fit = Math.max(
    0.5,
    Math.min(1, room.width / WHOLE, (room.height - NAME) / WHOLE),
  );
  return (
    <View
      style={styles.room}
      onLayout={({ nativeEvent: { layout } }) =>
        setRoom({ width: layout.width, height: layout.height })
      }
    >
      <Ring
        // Its gesture and places are measured for one size.
        key={fit}
        fit={fit}
        colour={colour}
        onPick={onPick}
        drawPicture={drawPicture}
      />
      <Text style={styles.name} maxFontSizeMultiplier={1.4}>
        {pictureColours[colour].label}
      </Text>
    </View>
  );
}

function Ring({
  fit,
  colour,
  onPick,
  drawPicture,
}: { fit: number } & React.ComponentProps<typeof ColourRing>) {
  const styles = useStyles();
  const still = useReducedMotion();
  const size = WHOLE * fit;
  const middle = size / 2;
  const radius = RADIUS * fit;
  const at = BINDING_NAMES.indexOf(colour);
  const angle = useSharedValue(ringAngle(at, COUNT));
  const place = useSharedValue(at);
  const dragging = useSharedValue(false);

  const settle = (i: number) => {
    'worklet';
    const to = shortWay(angle.value, ringAngle(i, COUNT));
    angle.value = still ? to : withSpring(to, spring.glide);
  };
  // A tapped colour: the handle goes round to it, the short way.
  useEffect(() => {
    if (dragging.value) return;
    place.value = at;
    settle(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const pass = (i: number) => {
    haptics.tick();
    onPick(BINDING_NAMES[i]);
  };
  const drag = Gesture.Pan()
    .withTestId('colour-drag')
    .minDistance(2)
    .onStart(() => {
      dragging.value = true;
    })
    .onUpdate(event => {
      angle.value = shortWay(
        angle.value,
        angleOf(event.x - middle, event.y - middle),
      );
      const near = nearestPlace(angle.value, COUNT);
      if (near === place.value) return;
      place.value = near;
      scheduleOnRN(pass, near);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      settle(place.value);
    });

  const handle = useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.sin(angle.value) * radius },
      { translateY: -Math.cos(angle.value) * radius },
    ],
  }));
  const round = (d: number) => ({
    width: d * fit,
    height: d * fit,
    borderRadius: (d * fit) / 2,
  });

  return (
    <GestureDetector gesture={drag}>
      <View
        testID="colour-ring"
        accessibilityRole="radiogroup"
        collapsable={false}
        style={[styles.ring, { width: size, height: size }]}
      >
        <View pointerEvents="none" style={[styles.line, round(2 * RADIUS)]} />
        <View pointerEvents="none">{drawPicture(PICTURE * fit)}</View>
        {BINDING_NAMES.map((each, i) => {
          const a = ringAngle(i, COUNT);
          return (
            <Pressable
              key={each}
              accessibilityRole="radio"
              accessibilityState={{ checked: each === colour }}
              accessibilityLabel={pictureColours[each].label}
              onPress={() => {
                if (each !== colour) pass(i);
              }}
              style={[
                styles.tap,
                {
                  left: middle + Math.sin(a) * radius - sizes.minTap / 2,
                  top: middle - Math.cos(a) * radius - sizes.minTap / 2,
                },
              ]}
            >
              <View
                style={[
                  round(DISC),
                  { backgroundColor: pictureColours[each].fill },
                ]}
              />
            </Pressable>
          );
        })}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.handle,
            round(HANDLE),
            {
              left: middle - (HANDLE * fit) / 2,
              top: middle - (HANDLE * fit) / 2,
              backgroundColor: pictureColours[colour].fill,
            },
            handle,
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((colors, type) => ({
  room: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', borderWidth: 1.5, borderColor: colors.rule },
  tap: {
    position: 'absolute',
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    ...StyleSheet.flatten(coverShadow),
    position: 'absolute',
    borderWidth: HANDLE_EDGE,
    borderColor: colors.leaf,
  },
  name: { ...type.headline, color: colors.ink, marginTop: spacing.md },
}));
