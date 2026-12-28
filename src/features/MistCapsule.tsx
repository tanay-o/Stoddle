// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The small capsule above the nav dial while its mist has a colour (user's decision 2026-12-14): a
 * leaf pill with a dot in the mist's colour and why, such as "Bluetooth is off". Tapping it opens
 * the same dialog as the sync line under a header, with the fix. While sync is off, a tap starts it (2026-12-28). "Sync is on" and a retry that
 * is starting have nothing to fix and take no taps. `DialMist` places it and fades it with the mist.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { mistCapsule } from '../domain/syncHealth';
import type { SyncMistTone } from '../domain/syncHealth';
import { useSyncHealth, useSyncProblem } from '../stores/syncHealth';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../ui/theme';
import { showSyncProblem } from './nearbyGate';

const warn = (error: unknown) => console.warn('[MistCapsule]', error);

export function MistCapsule({ tone }: { tone: SyncMistTone }) {
  const colors = useColors();
  const styles = useStyles();
  const problem = useSyncProblem();
  const shown = mistCapsule(tone, problem);
  if (!shown) return null;
  const { text, fix } = shown;
  const dot =
    tone === 'alarm'
      ? colors.danger
      : tone === 'struggle'
      ? colors.warning
      : colors.success;
  return (
    <Animated.View key={text} entering={FadeIn} exiting={FadeOut}>
      <Pressable
        testID="mist-capsule"
        accessibilityRole={fix ? 'button' : 'text'}
        accessibilityLiveRegion="polite"
        accessibilityLabel={text}
        accessibilityHint={
          fix && fix !== 'sync_off' ? 'Shows what to do.' : undefined
        }
        disabled={!fix}
        hitSlop={{
          top: spacing.sm,
          bottom: spacing.sm,
          left: spacing.sm,
          right: spacing.sm,
        }}
        onPress={() => {
          // The tap is the asking: no question on top of it.
          if (fix === 'sync_off')
            useSyncHealth.getState().fix().catch(warn);
          else if (fix) showSyncProblem(fix).catch(warn);
        }}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={styles.text}>{text}</Text>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  pill: {
    ...coverShadow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.minTap - spacing.md,
    paddingHorizontal: spacing.row,
    borderRadius: radius.capsule,
    backgroundColor: colors.leaf,
  },
  pressed: { backgroundColor: colors.pressed },
  dot: { width: spacing.sm, height: spacing.sm, borderRadius: radius.capsule },
  text: { ...type.footnote, color: colors.ink },
}));
