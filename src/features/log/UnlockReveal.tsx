// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reveal of an unlocked cover, in three beats over one card, nothing cut out and nothing
 * folded: the sealed card charges (it trembles a little while a glow and an edge in the tier's
 * colour build, with haptic ticks that grow firmer), it opens (the cover dissolves in, a touch
 * large, and settles as the glow eases to a resting edge), then the tier name stamps on with
 * confetti and a haptic sized to the tier. Then Use this cover or Keep current. With Reduce Motion
 * the cover only cross-fades in and the name shows, with no confetti; the haptic still plays. Each
 * beat starts when the one before it ends, on timers, so the reveal can't stall.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { BindingName } from '../../domain/bindings';
import { TIER_NAMES } from '../../domain/unlocks';
import type { Tier } from '../../domain/unlocks';
import { BookCover } from '../../ui/BookCover';
import { CoverGlow } from '../../ui/CoverGlow';
import { IconButton } from '../../ui/IconButton';
import { CheckIcon, ChevronRightIcon } from '../../ui/icons';
import { haptics } from '../../ui/haptics';
import { Foil } from '../../ui/Foil';
import { LockIcon } from '../../ui/icons';
import { duration, ease, motionTiming } from '../../ui/motion';
import { Stamp } from '../../ui/Stamp';
import { makeStyles, radius, spacing, useColors } from '../../ui/theme';
import { tierColor } from '../../ui/tiers';
import { CARD } from './LockedCard';

/** How long the sealed card charges before it opens. */
export const CHARGE_MS = 600;
/** Where in the charge each haptic tick lands, and how firm it is (`haptics.hold` steps). */
const TICKS = [
  { at: 0, step: 0 },
  { at: 0.4, step: 2 },
  { at: 0.75, step: 4 },
];
/** The glow's strength once the cover is open: a soft edge, not a lamp. */
const RESTING_GLOW = 0.55;
/** How long the stamp shows before `onRevealed`. */
const REVEALED_AFTER_MS = 1100;

export function UnlockReveal({
  tier,
  image,
  title,
  binding,
  onStamp,
  onUse,
  onKeep,
  foil,
  onRevealed,
}: {
  tier: Tier;
  image: string;
  title: string;
  binding: BindingName;
  /** The tier stamps on: the screen plays the confetti for it. */
  onStamp: (tier: Tier) => void;
  onUse?: () => void;
  onKeep?: () => void;
  /** The card's face before it opens is the cover pull's foil poster, not the lock (0.10.0). */
  foil?: boolean;
  /**
   * Given, the reveal hands over a moment after the stamp instead of offering Use and Keep: the
   * cover pull moves on to its admire view.
   */
  onRevealed?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const [stamped, setStamped] = useState(false);
  const charge = useSharedValue(0);
  const open = useSharedValue(reduceMotion ? 1 : 0);
  const glow = useSharedValue(reduceMotion ? RESTING_GLOW : 0);
  const fade = useSharedValue(reduceMotion ? 0 : 1);
  const stampedOnce = useRef(false);
  const tint = tierColor(colors, tier);
  // The screen's callbacks change on every render; the beats must not restart for that.
  const latest = useRef({ onStamp, onRevealed });
  latest.current = { onStamp, onRevealed };

  // Every beat is scheduled at once, so the reveal can't stall between two of them.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stamp = () => {
      setStamped(true);
      if (!stampedOnce.current) {
        stampedOnce.current = true;
        if (reduceMotion)
          fade.value = withTiming(1, motionTiming('quick', 'out', true));
        haptics.unlocked(tier);
        latest.current.onStamp(tier);
      }
      if (latest.current.onRevealed)
        timers.push(
          setTimeout(() => latest.current.onRevealed?.(), REVEALED_AFTER_MS),
        );
    };
    if (reduceMotion) {
      stamp();
      return () => timers.forEach(clearTimeout);
    }
    charge.value = withTiming(1, { duration: CHARGE_MS, easing: ease.in });
    glow.value = withTiming(1, { duration: CHARGE_MS, easing: ease.out });
    TICKS.forEach(({ at, step }) =>
      timers.push(setTimeout(() => haptics.hold(step), CHARGE_MS * at)),
    );
    timers.push(
      setTimeout(() => {
        open.value = withTiming(1, {
          duration: duration.standard,
          easing: ease.out,
        });
        glow.value = withTiming(RESTING_GLOW, {
          duration: duration.emphasized,
          easing: ease.out,
        });
      }, CHARGE_MS),
    );
    timers.push(setTimeout(stamp, CHARGE_MS + duration.standard));
    return () => timers.forEach(clearTimeout);
  }, [charge, open, glow, fade, reduceMotion, tier]);

  // The sealed card swells and trembles harder as it charges, then lets go.
  const front = useAnimatedStyle(() => ({
    opacity: 1 - open.value,
    transform: [
      { scale: 1 + 0.05 * charge.value + 0.04 * open.value },
      {
        rotateZ: `${
          Math.sin(charge.value * 28) * 1.6 * charge.value * (1 - open.value)
        }deg`,
      },
    ],
  }));
  // The cover arrives a touch large and settles to its size.
  const back = useAnimatedStyle(() => ({
    opacity: open.value * fade.value,
    transform: [{ scale: 1.06 - 0.06 * open.value }],
  }));
  // The edge lights as the card charges and stays as a thin rim on the open cover.
  const rim = useAnimatedStyle(() => ({
    opacity: 0.45 * charge.value + 0.5 * open.value,
    transform: [{ scale: 1 + 0.05 * charge.value * (1 - open.value) }],
  }));

  return (
    <View style={styles.box}>
      <View style={styles.card}>
        <CoverGlow
          binding={null}
          color={tint}
          width={CARD.width}
          height={CARD.height}
          strength={glow}
        />
        <Animated.View
          style={[styles.face, foil ? styles.foil : styles.locked, front]}
        >
          {foil ? (
            <Foil width={CARD.width} height={CARD.height} rx={radius.fore} />
          ) : (
            <LockIcon color={colors.faded} size={36} />
          )}
        </Animated.View>
        <Animated.View style={[styles.face, back]}>
          <BookCover
            binding={binding}
            size="large"
            title={title}
            image={image}
          />
        </Animated.View>
        <Animated.View
          testID="unlock-rim"
          pointerEvents="none"
          style={[styles.face, styles.rim, { borderColor: tint }, rim]}
        />
      </View>
      {stamped && (
        <View style={styles.after}>
          <Stamp title={TIER_NAMES[tier]} />
          {onRevealed ? null : (
            <View style={styles.choices}>
              <IconButton
                label="Keep the old one"
                variant="plain"
                icon={ChevronRightIcon}
                flip
                onPress={() => onKeep?.()}
              />
              <IconButton
                label="Use this cover"
                icon={CheckIcon}
                onPress={() => onUse?.()}
              />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  box: { alignItems: 'center', gap: spacing.sm },
  card: { width: CARD.width, height: CARD.height },
  face: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CARD.width,
    height: CARD.height,
  },
  locked: {
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foil: { borderRadius: radius.fore, overflow: 'hidden' },
  rim: { borderRadius: radius.fore, borderWidth: 2 },
  after: { alignItems: 'center', gap: spacing.sm },
  choices: { flexDirection: 'row', gap: spacing.xl * 2 },
}));
