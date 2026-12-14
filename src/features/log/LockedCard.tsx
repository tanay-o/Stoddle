// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A locked edition cover: a card the size of the big cover with dashed edges and a lock, and the
 * edition's year when known. No picture is fetched until it is unlocked. Three taps break it open
 * (user's call, 2026-11-23, in place of the 0.9 hold): each tap knocks the card with a firmer
 * haptic, fills a third of its gilt ring and cracks it further; the third bursts it open in a gilt
 * glow, and the reveal takes over with its confetti. Left alone for 2 s, the cracks heal and it
 * spends nothing. Screen readers get an Unlock action.
 *
 * With `bloom` the card also knows what an unlock costs: with too little Bloom it says so, links
 * to how to earn more, and a tap only plays a short "no".
 */
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path, Rect } from 'react-native-svg';

import { UNLOCK_COST } from '../../domain/bloom';
import { haptics } from '../../ui/haptics';
import { LockIcon } from '../../ui/icons';
import { duration, spring } from '../../ui/motion';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';

export const CARD = { width: 180, height: 264 };
/** Taps that break a card open. */
export const UNLOCK_TAPS = 3;
/** Left this long between taps, the cracks heal. */
const HEAL_MS = 2000;

const RING = 3;
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const PERIMETER = 2 * (CARD.width + CARD.height);

/** The cracks, from the lock outwards: the first tap draws the first, the second the rest. */
const CRACKS = [
  'M90 132 L76 104 L84 82 L70 52',
  'M90 132 L110 150 L104 176 L124 206 M90 132 L62 150 L70 178 L50 214',
];

export interface CardBloom {
  balance: number;
  onHowToEarn: () => void;
}

export function LockedCard({
  year,
  onTap,
  onHoldStart,
  onHoldCancel,
  onUnlock,
  bloom,
}: {
  year: number | null;
  /** Each tap that doesn't yet unlock: the screen can say how many are left. */
  onTap: (left: number) => void;
  /** The first tap: the cover can start on its way. */
  onHoldStart?: () => void;
  /** The cracks healed before the third tap. */
  onHoldCancel?: () => void;
  /** The third tap, or the screen reader's Unlock action. */
  onUnlock: () => void;
  /** The Bloom side of the card. Left out (the cards beside the middle one), it is plain. */
  bloom?: CardBloom;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const shake = useSharedValue(0);
  const fill = useSharedValue(0);
  const burst = useSharedValue(0);
  const crack1 = useSharedValue(0);
  const crack2 = useSharedValue(0);
  const [taps, setTaps] = useState(0);
  const heal = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cost = UNLOCK_COST.normal;
  const short = !!bloom && bloom.balance < cost;

  const card = useAnimatedStyle(() => ({
    opacity: 1 - burst.value,
    transform: [
      { translateX: shake.value },
      { scale: reduceMotion ? 1 : 1 + 0.12 * burst.value },
    ],
  }));
  const glow = useAnimatedStyle(() => ({
    opacity: burst.value === 0 ? 0 : 1 - burst.value * 0.9,
    transform: [{ scale: 0.9 + 0.5 * burst.value }],
  }));
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: PERIMETER * (1 - fill.value),
  }));
  const firstCrack = useAnimatedProps(() => ({ strokeOpacity: crack1.value }));
  const moreCracks = useAnimatedProps(() => ({ strokeOpacity: crack2.value }));

  function clearHeal() {
    if (heal.current) clearTimeout(heal.current);
    heal.current = null;
  }

  function healAll() {
    clearHeal();
    setTaps(0);
    fill.value = withSpring(0, spring.glide);
    crack1.value = withTiming(0, { duration: duration.standard });
    crack2.value = withTiming(0, { duration: duration.standard });
    onHoldCancel?.();
  }
  const healRef = useRef(healAll);
  healRef.current = healAll;

  // A call or the app going to the background heals it, like waiting.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next !== 'active') healRef.current();
    });
    return () => {
      sub.remove();
      clearHeal();
    };
  }, []);

  function knock(strength: number) {
    if (reduceMotion) return;
    const step = { duration: duration.quick / 3 };
    shake.value = withSequence(
      withTiming(-4 * strength, step),
      withTiming(4 * strength, step),
      withSpring(0, spring.glide),
    );
  }

  function tap() {
    if (short) {
      haptics.notEnough();
      onTap(UNLOCK_TAPS);
      return;
    }
    const next = taps + 1;
    clearHeal();
    if (next === 1) onHoldStart?.();
    fill.value = withTiming(next / UNLOCK_TAPS, {
      duration: duration.quick,
      easing: Easing.out(Easing.cubic),
    });
    if (next < UNLOCK_TAPS) {
      setTaps(next);
      haptics.hold(next * 3);
      knock(next);
      if (next === 1)
        crack1.value = withTiming(1, { duration: duration.quick });
      else crack2.value = withTiming(1, { duration: duration.quick });
      heal.current = setTimeout(() => healRef.current(), HEAL_MS);
      onTap(UNLOCK_TAPS - next);
      return;
    }
    // The third tap: it bursts open in a gilt glow, and the reveal takes over.
    setTaps(0);
    haptics.shelfStrong();
    knock(3);
    if (reduceMotion) {
      onUnlock();
      return;
    }
    burst.value = withTiming(
      1,
      { duration: duration.standard, easing: Easing.out(Easing.cubic) },
      finished => {
        if (finished) scheduleOnRN(onUnlock);
      },
    );
  }

  const label = year ? `Locked cover, ${year}` : 'Locked cover';
  return (
    <View style={styles.box}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          { shadowColor: colors.gilt, borderColor: colors.gilt },
          glow,
        ]}
      />
      <Animated.View style={card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={`Tap ${UNLOCK_TAPS} times to unlock`}
          accessibilityActions={[{ name: 'unlock', label: 'Unlock' }]}
          onAccessibilityAction={event => {
            if (event.nativeEvent.actionName !== 'unlock') return;
            if (short) haptics.notEnough();
            else onUnlock();
          }}
          onPress={tap}
          style={styles.card}
        >
          <LockIcon color={colors.faded} size={36} />
          {year ? <Text style={styles.year}>{year}</Text> : null}
          <View style={styles.over} pointerEvents="none">
            <Svg width={CARD.width} height={CARD.height}>
              <AnimatedPath
                d={CRACKS[0]}
                stroke={colors.faded}
                strokeWidth={1.5}
                fill="none"
                animatedProps={firstCrack}
              />
              <AnimatedPath
                d={CRACKS[1]}
                stroke={colors.faded}
                strokeWidth={1.5}
                fill="none"
                animatedProps={moreCracks}
              />
              <AnimatedRect
                x={RING / 2}
                y={RING / 2}
                width={CARD.width - RING}
                height={CARD.height - RING}
                rx={radius.sm}
                stroke={colors.gilt}
                strokeWidth={RING}
                fill="none"
                strokeDasharray={`${PERIMETER} ${PERIMETER}`}
                animatedProps={ring}
              />
            </Svg>
          </View>
        </Pressable>
      </Animated.View>
      {/* Siblings of the card, not children: an accessible parent hides its children from VoiceOver. */}
      {bloom && short ? (
        <View style={styles.foot}>
          <Text style={styles.short}>
            {`You need ${cost} Bloom. You have ${bloom.balance}.`}
          </Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="How to earn more"
            hitSlop={spacing.sm}
            onPress={bloom.onHowToEarn}
          >
            <Text style={styles.link}>How to earn more</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  box: { width: CARD.width, height: CARD.height },
  card: {
    width: CARD.width,
    height: CARD.height,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  year: { ...type.footnote, color: colors.faded },
  foot: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.sm,
    alignItems: 'center',
    gap: spacing.xs,
  },
  short: { ...type.footnote, color: colors.faded, textAlign: 'center' },
  link: { ...type.footnote, color: colors.buckram },
  // The burst: a gilt glow round the card as it breaks open.
  glow: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CARD.width,
    height: CARD.height,
    borderRadius: radius.sm,
    borderWidth: 2,
    shadowOpacity: 0.9,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  over: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
}));
