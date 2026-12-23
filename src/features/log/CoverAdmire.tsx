// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A cover just opened, to admire (0.10.0): alone in the middle of the screen with room all round,
 * a deep layered shadow under it, and a sheen of light across it that moves as the phone tilts or a
 * finger drags it, like a foil card held to the light. Its rarity and edition sit underneath, then
 * Use this cover and Keep current. With Reduce Motion the cover stays still and only fades in.
 */
import React, { useEffect, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import type { BindingName } from '../../domain/bindings';
import { TILT } from '../../domain/tilt';
import { TIER_NAMES } from '../../domain/unlocks';
import type { Tier } from '../../domain/unlocks';
import { coverColoursLater, knownCoverColours } from '../../data/coverColours';
import { BookCover } from '../../ui/BookCover';
import { IconButton } from '../../ui/IconButton';
import { CheckIcon, ChevronRightIcon } from '../../ui/icons';
import { motionTiming } from '../../ui/motion';
import {
  gradients,
  makeStyles,
  radius,
  spacing,
  useColors,
} from '../../ui/theme';
import { tierColor } from '../../ui/tiers';
import { CARD } from './LockedCard';
import { useCoverLean } from './useCoverLean';

/** The most the cover leans, in degrees, from tilt or a drag. */
export const ADMIRE_MAX_TILT = TILT.maxDeg;

export function CoverAdmire({
  image,
  title,
  binding,
  tier,
  facts,
  onUse,
  onKeep,
}: {
  image: string;
  title: string;
  binding: BindingName;
  tier: Tier;
  /** The edition's year and pages, as shown on its poster. */
  facts: string[];
  onUse: () => void;
  onKeep: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // As large as the screen allows, with spacing.xl clear on every side and room for the lines below.
  const scale = Math.min(
    (width - spacing.xl * 2) / CARD.width,
    (height - insets.top - insets.bottom - 260) / CARD.height,
    1.6,
  );
  const shown = { width: CARD.width * scale, height: CARD.height * scale };
  const appear = useSharedValue(0);
  // The background takes the cover's own colours, read off the opening frame.
  const [tints, setTints] = useState<string[]>(
    () => knownCoverColours(image) ?? [],
  );
  useEffect(() => {
    let live = true;
    coverColoursLater(image).then(found => {
      if (live && found.length > 0) setTints(found);
    });
    return () => {
      live = false;
    };
  }, [image]);
  const dark = colors.statusBar === 'light-content';
  const backdrop =
    tints.length >= 2
      ? tints
      : dark
      ? gradients.admire.dark
      : gradients.admire.light;

  useEffect(() => {
    appear.value = withTiming(
      1,
      motionTiming('emphasized', 'out', reduceMotion),
    );
  }, [appear, reduceMotion]);

  // The phone's turn and a finger's drag lean the card, flat at the way the phone is held.
  const { lean, gesture } = useCoverLean();

  const cardStyle = useAnimatedStyle(() => {
    const l = lean.value;
    return {
      opacity: appear.value,
      transform: [
        { perspective: 700 },
        { scale: reduceMotion ? 1 : 0.92 + 0.08 * appear.value },
        { rotateY: `${l.x}deg` },
        { rotateX: `${l.y}deg` },
      ],
    };
  });
  const sheenStyle = useAnimatedStyle(() => {
    const l = lean.value;
    return {
      transform: [
        {
          translateX: interpolate(
            l.x - l.y * 0.5,
            [-ADMIRE_MAX_TILT, ADMIRE_MAX_TILT],
            [-shown.width * 0.15, -shown.width * 1.85],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });
  // The side turned away from the light darkens a little, so the lean reads as depth.
  const shadeLeftStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      lean.value.x,
      [0, ADMIRE_MAX_TILT],
      [0, 0.28],
      Extrapolation.CLAMP,
    ),
  }));
  const shadeRightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      lean.value.x,
      [-ADMIRE_MAX_TILT, 0],
      [0.28, 0],
      Extrapolation.CLAMP,
    ),
  }));
  const shadowStyle = useAnimatedStyle(() => {
    const l = lean.value;
    return {
      opacity: appear.value,
      transform: [
        { translateX: -l.x * 1.5 },
        { translateY: 18 + l.y * 1.5 },
        { scaleX: 0.92 },
      ],
    };
  });

  return (
    <View
      testID="cover-admire"
      style={[
        styles.root,
        {
          paddingTop: insets.top + spacing.xl,
          paddingBottom: insets.bottom + spacing.xl,
        },
      ]}
    >
      {/* A soft wash of the cover's colours, drawn once; nothing behind the card moves. */}
      <Svg
        style={styles.backdrop}
        width={width}
        height={height}
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="0.4" y2="1">
            {backdrop.map((c, i) => (
              <Stop
                key={i}
                offset={i / Math.max(1, backdrop.length - 1)}
                stopColor={c}
                stopOpacity={dark ? 0.55 : 0.35}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill={colors.paper} />
        <Rect width={width} height={height} fill="url(#wash)" />
      </Svg>
      <GestureDetector gesture={gesture}>
        <View style={[styles.stage, shown]}>
          {/* A soft, wide shadow on the paper, under the card's own close one. */}
          {/*
            A drawn shadow, not a native one: iOS works a native shadow out again every frame the
            card leans, and it flickers. This one is painted once and only moves.
          */}
          <Animated.View
            style={[styles.groundShadow, shown, shadowStyle]}
            pointerEvents="none"
          >
            <Svg width={shown.width * 1.3} height={shown.height * 0.5}>
              <Defs>
                <RadialGradient id="ground" cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0" stopColor={colors.ink} stopOpacity={0.45} />
                  <Stop
                    offset="0.6"
                    stopColor={colors.ink}
                    stopOpacity={0.15}
                  />
                  <Stop offset="1" stopColor={colors.ink} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Ellipse
                cx={(shown.width * 1.3) / 2}
                cy={(shown.height * 0.5) / 2}
                rx={(shown.width * 1.3) / 2}
                ry={(shown.height * 0.5) / 2}
                fill="url(#ground)"
              />
            </Svg>
          </Animated.View>
          <Animated.View style={[shown, styles.card, cardStyle]}>
            <View
              style={{
                transform: [{ scale }],
                width: CARD.width,
                height: CARD.height,
              }}
            >
              <BookCover
                binding={binding}
                size="large"
                title={title}
                image={image}
                shadow={false}
              />
            </View>
            <View style={[styles.clip, shown]} pointerEvents="none">
              <Animated.View style={[styles.fill, shadeLeftStyle]}>
                <Svg width={shown.width} height={shown.height}>
                  <Defs>
                    <LinearGradient id="shadeL" x1="0" y1="0" x2="1" y2="0">
                      <Stop
                        offset="0"
                        stopColor={gradients.shade}
                        stopOpacity={1}
                      />
                      <Stop
                        offset="0.7"
                        stopColor={gradients.shade}
                        stopOpacity={0}
                      />
                    </LinearGradient>
                  </Defs>
                  <Rect
                    width={shown.width}
                    height={shown.height}
                    fill="url(#shadeL)"
                  />
                </Svg>
              </Animated.View>
              <Animated.View style={[styles.fill, shadeRightStyle]}>
                <Svg width={shown.width} height={shown.height}>
                  <Defs>
                    <LinearGradient id="shadeR" x1="1" y1="0" x2="0" y2="0">
                      <Stop
                        offset="0"
                        stopColor={gradients.shade}
                        stopOpacity={1}
                      />
                      <Stop
                        offset="0.7"
                        stopColor={gradients.shade}
                        stopOpacity={0}
                      />
                    </LinearGradient>
                  </Defs>
                  <Rect
                    width={shown.width}
                    height={shown.height}
                    fill="url(#shadeR)"
                  />
                </Svg>
              </Animated.View>
              {/* A narrow band of light, three cards wide, that slides across as the cover leans. */}
              <Animated.View
                style={[
                  { width: shown.width * 3, height: shown.height },
                  sheenStyle,
                ]}
              >
                <Svg width={shown.width * 3} height={shown.height}>
                  <Defs>
                    <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="0.35">
                      {gradients.reflection.map(r => (
                        <Stop
                          key={r.offset}
                          offset={r.offset}
                          stopColor={r.color}
                          stopOpacity={r.opacity}
                        />
                      ))}
                    </LinearGradient>
                  </Defs>
                  <Rect
                    width={shown.width * 3}
                    height={shown.height}
                    fill="url(#sheen)"
                  />
                </Svg>
              </Animated.View>
            </View>
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={styles.lines}>
        <Text style={[styles.tier, { color: tierColor(colors, tier) }]}>
          {TIER_NAMES[tier]}
        </Text>
        {facts.length > 0 ? (
          <Text style={styles.facts}>{facts.join(' · ')}</Text>
        ) : null}
      </View>
      <View style={styles.choices}>
        <IconButton
          label="Keep the old one"
          variant="plain"
          onPress={onKeep}
          icon={ChevronRightIcon}
          flip
        />
        <IconButton label="Use this cover" onPress={onUse} icon={CheckIcon} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
  },
  backdrop: { position: 'absolute', top: 0, left: 0 },
  stage: { alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'center', justifyContent: 'center' },
  clip: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
    borderTopRightRadius: radius.fore,
    borderBottomRightRadius: radius.fore,
    borderTopLeftRadius: radius.spine,
    borderBottomLeftRadius: radius.spine,
  },
  fill: { position: 'absolute', top: 0, left: 0 },
  groundShadow: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  lines: { alignItems: 'center', gap: spacing.xs },
  tier: { ...type.headline2 },
  facts: { ...type.subhead, color: colors.faded },
  choices: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xl * 2,
  },
}));
