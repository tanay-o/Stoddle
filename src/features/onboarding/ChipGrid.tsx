// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  ZoomIn,
  useReducedMotion,
} from 'react-native-reanimated';

import { CheckIcon } from '../../ui/icons';
import { haptics } from '../../ui/haptics';
import { duration } from '../../ui/motion';
import { makeStyles, radius, spacing } from '../../ui/theme';

interface Props {
  items: readonly string[];
  selected: readonly string[];
  onToggle(item: string): void;
  /** At most this many; the rest dim and refuse. */
  max?: number;
  /** Shown text when it differs from the item. */
  labels?: Record<string, string>;
  /** Each line of them in the middle, as in setup. */
  centred?: boolean;
  /** The wait between one chip's entrance and the next. */
  staggerMs?: number;
}

const STAGGER_MS = 40;

/** Big round choices that wrap, each one on or off. */
export function ChipGrid({
  items,
  selected,
  onToggle,
  max,
  labels,
  centred = false,
  staggerMs = STAGGER_MS,
}: Props) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const full = max !== undefined && selected.length >= max;
  return (
    <View style={[styles.grid, centred && styles.centred]}>
      {items.map((item, index) => {
        const on = selected.includes(item);
        const blocked = full && !on;
        return (
          <Animated.View
            key={item}
            entering={
              reduced
                ? undefined
                : FadeInDown.duration(duration.standard).delay(
                    index * staggerMs,
                  )
            }
          >
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: blocked }}
              accessibilityLabel={labels?.[item] ?? item}
              onPress={() => {
                if (blocked) {
                  haptics.cancel();
                  return;
                }
                haptics.choose();
                onToggle(item);
              }}
              style={({ pressed }) => [
                styles.chip,
                on && styles.on,
                blocked && styles.blocked,
                pressed && !on && styles.pressed,
              ]}
            >
              {on && (
                <Animated.View
                  entering={reduced ? undefined : ZoomIn.springify()}
                >
                  <CheckIcon size={14} color={styles.onText.color as string} />
                </Animated.View>
              )}
              <Text style={[styles.text, on && styles.onText]}>
                {labels?.[item] ?? item}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  centred: { justifyContent: 'center' },
  chip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  on: { backgroundColor: colors.buckram, borderColor: colors.buckram },
  pressed: { backgroundColor: colors.pressed },
  blocked: { opacity: 0.4 },
  text: { ...type.body, color: colors.ink },
  onText: { color: colors.onAccent },
}));
