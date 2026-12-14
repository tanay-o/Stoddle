// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import type { ReactNode } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Circle, G, Path, Rect } from 'react-native-svg';
import type { GProps } from 'react-native-svg';

import { duration, spring } from './motion';

import { Icon, tabIconParts } from './icons';
import type { IconProps } from './icons';

type AnimatedViewStyle = React.ComponentProps<typeof Animated.View>['style'];

export interface TabIconProps extends IconProps {
  /** The bar draws each icon twice, selected and not, and fades between them. Only the selected copy moves. */
  focused: boolean;
  /** Goes up by one each time the tab is chosen or tapped again. Each change plays the icon once. */
  play: number;
}

/**
 * Each icon's own move is the whole play: parts move inside the drawing at their real size, and the
 * icon is never scaled as a picture, which is what made it look soft. With Reduce Motion the icon
 * only fades up from 40%.
 */
const FADE_FROM = 0.4;
const FADE_MS = duration.quick;
/** The first half of each part's move. The kit's pop brings it home, about 300 ms in all. */
const OUT_MS = 110;
const SETTLE = spring.pop;
const AnimatedG = Animated.createAnimatedComponent(G);
const out = (to: number) =>
  withTiming(to, { duration: OUT_MS, easing: Easing.out(Easing.quad) });
/** Out to `to` (in icon units, or degrees), then a spring back to rest. */
const nudge = (to: number) => withSequence(out(to), withSpring(0, SETTLE));

/** Calls `start` when `play` changes on the selected copy, but not when the bar first draws. */
function usePlay(play: number, focused: boolean, start: () => void): void {
  const last = useRef(play);
  useEffect(() => {
    if (play === last.current) return;
    last.current = play;
    if (focused) start();
  }, [play, focused, start]);
}

/** Holds the layers of one icon and plays the press (or, with Reduce Motion, the fade). */
function Frame({
  size,
  press,
  reduceMotion,
  children,
}: {
  size: number;
  press: SharedValue<number>;
  reduceMotion: boolean;
  children: ReactNode;
}) {
  const animated = useAnimatedStyle(() => ({
    opacity: reduceMotion ? press.value : 1,
  }));
  return (
    <Animated.View style={[{ width: size, height: size }, animated]}>
      {children}
    </Animated.View>
  );
}

/** One part of an icon, drawn in the full 24 box so the parts line up, and moved on its own. */
function Layer({
  style,
  children,
  ...icon
}: IconProps & { style?: AnimatedViewStyle; children: ReactNode }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Icon {...icon}>{children}</Icon>
    </Animated.View>
  );
}

/** The shared start of every icon's move: the press, or the fade with Reduce Motion. */
function usePress(reduceMotion: boolean) {
  const press = useSharedValue(1);
  const pressIn = useCallback(() => {
    if (!reduceMotion) return;
    press.value = FADE_FROM;
    press.value = withTiming(1, { duration: FADE_MS });
  }, [press, reduceMotion]);
  return { press, pressIn };
}

const { circle, log, events, me, chat } = tabIconParts;

/** Circle: the reader behind steps in beside the one in front, who looks up. The circle gathers. */
export function CircleTabIcon({ color, size, focused, play }: TabIconProps) {
  const reduceMotion = useReducedMotion();
  const { press, pressIn } = usePress(reduceMotion);
  const step = useSharedValue(0);
  const look = useSharedValue(0);
  const unit = size / 24;

  const start = useCallback(() => {
    pressIn();
    if (reduceMotion) return;
    step.value = nudge(-3);
    look.value = withDelay(60, nudge(-2));
  }, [pressIn, reduceMotion, step, look]);
  usePlay(play, focused, start);

  const back = useAnimatedStyle(() => ({
    transform: [{ translateX: step.value * unit }],
  }));
  const front = useAnimatedStyle(() => ({
    transform: [{ translateY: look.value * unit }],
  }));

  return (
    <Frame size={size} press={press} reduceMotion={reduceMotion}>
      <Layer color={color} size={size} style={back}>
        {circle.back.map(d => (
          <Path key={d} d={d} />
        ))}
      </Layer>
      <Layer color={color} size={size} style={front}>
        <Circle {...circle.frontHead} />
        <Path d={circle.front} />
      </Layer>
    </Frame>
  );
}

/** Log: the book opens from its spine. */
export function LogTabIcon({ color, size, focused, play }: TabIconProps) {
  const reduceMotion = useReducedMotion();
  const { press, pressIn } = usePress(reduceMotion);
  const open = useSharedValue(1);

  const start = useCallback(() => {
    pressIn();
    if (reduceMotion) return;
    open.value = 0.45;
    open.value = withSpring(1, SETTLE);
  }, [pressIn, reduceMotion, open]);
  usePlay(play, focused, start);

  // The spine sits on the centre line (x 12 of the 24 box): the covers open from it, redrawn at
  // each step rather than a picture stretched. The matrix goes to the group's native `matrix` prop
  // ([a, b, c, d, e, f]), not `transform`: Reanimated writes an animated `transform` straight to
  // the Android view and aborts the app when its items are numbers rather than objects.
  const book = useAnimatedProps<GProps & { matrix: number[] }>(() => ({
    matrix: [open.value, 0, 0, 1, 12 * (1 - open.value), 0],
  }));

  return (
    <Frame size={size} press={press} reduceMotion={reduceMotion}>
      <Layer color={color} size={size}>
        <AnimatedG animatedProps={book}>
          <Path d={log.book} />
          <Path d={log.spine} />
        </AnimatedG>
      </Layer>
    </Frame>
  );
}

/** Events: the calendar tips like a page being turned, and its rings hop. */
export function EventsTabIcon({ color, size, focused, play }: TabIconProps) {
  const reduceMotion = useReducedMotion();
  const { press, pressIn } = usePress(reduceMotion);
  const tip = useSharedValue(0);
  const hop = useSharedValue(0);
  const unit = size / 24;

  const start = useCallback(() => {
    pressIn();
    if (reduceMotion) return;
    tip.value = nudge(-8);
    hop.value = withDelay(40, nudge(-2.5));
  }, [pressIn, reduceMotion, tip, hop]);
  usePlay(play, focused, start);

  const calendar = useAnimatedStyle(() => ({
    transform: [{ rotate: `${tip.value}deg` }],
  }));
  const rings = useAnimatedStyle(() => ({
    transform: [{ translateY: hop.value * unit }],
  }));

  return (
    <Frame size={size} press={press} reduceMotion={reduceMotion}>
      <Animated.View style={[StyleSheet.absoluteFill, calendar]}>
        <Layer color={color} size={size}>
          <Rect {...events.page} />
          <Path d={events.header} />
        </Layer>
        <Layer color={color} size={size} style={rings}>
          {events.rings.map(d => (
            <Path key={d} d={d} />
          ))}
        </Layer>
      </Animated.View>
    </Frame>
  );
}

/** Me: a small nod. */
export function MeTabIcon({ color, size, focused, play }: TabIconProps) {
  const reduceMotion = useReducedMotion();
  const { press, pressIn } = usePress(reduceMotion);
  const nod = useSharedValue(0);
  const unit = size / 24;

  const start = useCallback(() => {
    pressIn();
    if (reduceMotion) return;
    nod.value = withSequence(
      out(1.8),
      withTiming(-0.6, { duration: OUT_MS, easing: Easing.inOut(Easing.quad) }),
      withSpring(0, SETTLE),
    );
  }, [pressIn, reduceMotion, nod]);
  usePlay(play, focused, start);

  const head = useAnimatedStyle(() => ({
    transform: [{ translateY: nod.value * unit }],
  }));

  return (
    <Frame size={size} press={press} reduceMotion={reduceMotion}>
      <Layer color={color} size={size}>
        <Path d={me.shoulders} />
      </Layer>
      <Layer color={color} size={size} style={head}>
        <Circle {...me.head} />
      </Layer>
    </Frame>
  );
}

/** Messages: the three dots inside the bubble lift in turn, as when someone is typing. */
export function MessagesTabIcon({ color, size, focused, play }: TabIconProps) {
  const reduceMotion = useReducedMotion();
  const { press, pressIn } = usePress(reduceMotion);
  const d0 = useSharedValue(0);
  const d1 = useSharedValue(0);
  const d2 = useSharedValue(0);
  const unit = size / 24;

  const start = useCallback(() => {
    pressIn();
    if (reduceMotion) return;
    d0.value = nudge(-1);
    d1.value = withDelay(60, nudge(-1));
    d2.value = withDelay(120, nudge(-1));
  }, [pressIn, reduceMotion, d0, d1, d2]);
  usePlay(play, focused, start);

  const s0 = useAnimatedStyle(() => ({ transform: [{ translateY: d0.value * unit }] }));
  const s1 = useAnimatedStyle(() => ({ transform: [{ translateY: d1.value * unit }] }));
  const s2 = useAnimatedStyle(() => ({ transform: [{ translateY: d2.value * unit }] }));

  return (
    <Frame size={size} press={press} reduceMotion={reduceMotion}>
      <Layer color={color} size={size}>
        <Path d={chat.bubble} />
      </Layer>
      {[s0, s1, s2].map((style, i) => (
        <Layer key={i} color={color} size={size} style={style}>
          <Circle {...chat.dots[i]} fill={color} />
        </Layer>
      ))}
    </Frame>
  );
}
