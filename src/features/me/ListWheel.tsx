// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me's shelf wheel (0.10.0): the five piles and your own lists side by side on a sideways wheel,
 * like Log's shelves turned on their side. Each stop is a small fan of up to three covers with the
 * shelf's name and how many books are on it; the stop in the middle is full size and the others
 * shrink and dip away on a curve, with the shelf's haptic each time one reaches the middle. A tap on
 * the middle stop opens it; a tap on another brings it to the middle. The last stop is New list.
 */
import React, { useCallback, useMemo, useRef } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { ComponentRef } from 'react';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BindingName } from '../../domain/bindings';
import type { Rect } from '../../domain/coverFlight';
import { FAN_COVERS, FAN_FOOT, fanPose } from '../../domain/shelfFan';
import { measureInWindow } from '../../ui/measure';
import { haptics } from '../../ui/haptics';
import { PlusIcon } from '../../ui/icons';
import {
  coverSizes,
  makeStyles,
  radius,
  spacing,
  useColors,
} from '../../ui/theme';
import { MyCover } from '../MyCover';
import { useCoverBoxes } from '../useCoverBoxes';

/** How far apart the stops sit, and how the curve shrinks and drops the ones off the middle. */
const STEP = 132;
const SHRINK = 0.18;
const DIP = 10;
const FAN = coverSizes.title;

export interface WheelStop {
  key: string;
  title: string;
  count: number;
  /** Up to three covers, front first. */
  covers: {
    id: string;
    binding: BindingName;
    title: string;
    image?: string;
  }[];
}

export function ListWheel({
  stops,
  onOpen,
  onNewList,
}: {
  stops: WheelStop[];
  /** A stop opened, with where its fan was in the window (null when it can't be measured). */
  onOpen: (key: string, from: Rect | null) => void;
  onNewList: () => void;
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const index = useRef(0);
  const scroll = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const covers = useMemo(() => stops.flatMap(stop => stop.covers), [stops]);
  const { tallest: most } = useCoverBoxes('title', covers);
  const tallest = Math.max(FAN.height, most);
  const count = stops.length + 1;
  const fans = useRef<Record<string, ComponentRef<typeof View> | null>>({});
  const openStop = (key: string) => {
    measureInWindow(fans.current[key]).then(from => onOpen(key, from));
  };

  const onScroll = useAnimatedScrollHandler(event => {
    x.value = event.contentOffset.x;
  });
  const tick = useCallback((next: number) => {
    index.current = next;
    haptics.shelf();
  }, []);
  useAnimatedReaction(
    () => Math.max(0, Math.min(count - 1, Math.round(x.value / STEP))),
    (next, previous) => {
      if (previous !== null && next !== previous) scheduleOnRN(tick, next);
    },
    [count],
  );

  const press = (i: number, act: () => void) => {
    if (i === index.current) {
      haptics.choose();
      act();
    } else scroll.current?.scrollTo({ x: i * STEP, animated: true });
  };

  return (
    <Animated.ScrollView
      ref={scroll}
      testID="list-wheel"
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={STEP}
      decelerationRate="fast"
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingHorizontal: (width - STEP) / 2 }}
      style={styles.wheel}
    >
      {stops.map((stop, i) => (
        <Stop key={stop.key} index={i} x={x}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${stop.title}, ${
              stop.count === 1 ? '1 book' : `${stop.count} books`
            }`}
            onPress={() => press(i, () => openStop(stop.key))}
            style={styles.stop}
          >
            <View
              ref={view => {
                fans.current[stop.key] = view;
              }}
              collapsable={false}
              style={[styles.fan, { height: tallest + FAN_FOOT * 2 }]}
            >
              {stop.covers.length === 0 ? (
                <View style={[styles.empty, FAN]} />
              ) : (
                [...stop.covers]
                  .slice(0, FAN_COVERS)
                  .reverse()
                  .map((c, j, all) => {
                    const depth = all.length - 1 - j;
                    const pose = fanPose(depth);
                    return (
                      <View
                        key={j}
                        style={[
                          styles.fanCover,
                          {
                            transform: [
                              { translateX: pose.translateX },
                              { rotate: `${pose.rotate}deg` },
                              { scale: pose.scale },
                            ],
                          },
                        ]}
                      >
                        <MyCover
                          bookId={c.id}
                          binding={c.binding}
                          size="title"
                          title={c.title}
                          image={c.image}
                        />
                      </View>
                    );
                  })
              )}
            </View>
            <Text style={styles.title} numberOfLines={1}>
              {stop.title}
            </Text>
            <Text style={styles.count}>{stop.count}</Text>
          </Pressable>
        </Stop>
      ))}
      <Stop index={stops.length} x={x}>
        <NewList
          tall={tallest}
          onPress={() => press(stops.length, onNewList)}
        />
      </Stop>
    </Animated.ScrollView>
  );
}

function NewList({ tall, onPress }: { tall: number; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="New list"
      onPress={onPress}
      style={styles.stop}
    >
      <View style={[styles.fan, { height: tall + FAN_FOOT * 2 }]}>
        <View style={[styles.empty, styles.newList, FAN]}>
          <PlusIcon color={colors.buckram} size={28} />
        </View>
      </View>
      <Text style={styles.title}>New list</Text>
      <Text style={styles.count}> </Text>
    </Pressable>
  );
}

/** One stop, posed by how far it sits from the middle. */
function Stop({
  index,
  x,
  children,
}: {
  index: number;
  x: SharedValue<number>;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const pose = useAnimatedStyle(() => {
    const d = Math.abs(index - x.value / STEP);
    return {
      opacity: interpolate(d, [0, 2.5], [1, 0.45], Extrapolation.CLAMP),
      transform: [
        {
          scale: interpolate(d, [0, 1], [1, 1 - SHRINK], Extrapolation.CLAMP),
        },
        {
          translateY: interpolate(d, [0, 2], [0, DIP * 2], Extrapolation.CLAMP),
        },
      ],
    };
  });
  return <Animated.View style={[styles.slot, pose]}>{children}</Animated.View>;
}

const useStyles = makeStyles((colors, type, fonts) => ({
  wheel: { flexGrow: 0 },
  slot: { width: STEP, alignItems: 'center', paddingVertical: spacing.sm },
  stop: { alignItems: 'center', gap: 2, width: STEP - spacing.sm },
  fan: {
    width: FAN.width + 24,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: FAN_FOOT,
    marginBottom: spacing.xs,
  },
  fanCover: { position: 'absolute', bottom: FAN_FOOT },
  empty: {
    borderRadius: radius.fore,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
  },
  newList: { alignItems: 'center', justifyContent: 'center' },
  title: {
    ...type.subhead,
    fontFamily: fonts.semiBold,
    color: colors.ink,
    textAlign: 'center',
  },
  count: { ...type.footnote, color: colors.faded },
}));
