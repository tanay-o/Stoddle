// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { LANGUAGES, MORE_LANGUAGES } from '../../domain/profiles';
import { haptics } from '../../ui/haptics';
import { ChevronDownIcon } from '../../ui/icons';
import { duration, ease } from '../../ui/motion';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { ChipGrid } from './ChipGrid';

interface Props {
  selected: readonly string[];
  onToggle(language: string): void;
  /** As in setup: each line in the middle, and words in place of the arrow. */
  centred?: boolean;
}

const STAGGER_MS = 15;

/**
 * The language chips of onboarding and the profile editor: the main ones, then an arrow for the
 * rest. A chosen one from behind the arrow shows even while it is closed.
 */
export function LanguagePicker({ selected, onToggle, centred }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  // Unchosen while closed: it stays until the arrow is used, so no button moves under a finger.
  const [kept, setKept] = useState<string[]>([]);
  const more: readonly string[] = MORE_LANGUAGES;
  const shown = LANGUAGES.filter(
    l => open || !more.includes(l) || selected.includes(l) || kept.includes(l),
  );

  const turn = useSharedValue(0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));
  const flip = () => {
    haptics.choose();
    turn.value = withTiming(open ? 0 : 1, {
      duration: duration.standard,
      easing: ease.out,
    });
    setKept([]);
    setOpen(!open);
  };

  return (
    <View style={styles.box}>
      <ChipGrid
        items={shown}
        centred={centred}
        selected={selected}
        staggerMs={STAGGER_MS}
        onToggle={language => {
          if (!open && more.includes(language)) setKept(k => [...k, language]);
          onToggle(language);
        }}
      />
      <Animated.View layout={LinearTransition.duration(duration.standard)}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? 'Fewer languages' : 'More languages'}
          onPress={flip}
          style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
          hitSlop={spacing.sm}
        >
          {centred ? (
            <Text style={styles.more}>
              {open ? 'Fewer languages' : 'More languages'}
            </Text>
          ) : (
            <Animated.View style={chevronStyle}>
              <ChevronDownIcon color={colors.buckram} size={sizes.rowIcon} />
            </Animated.View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  box: { gap: spacing.xs },
  arrow: { alignSelf: 'center', paddingVertical: spacing.xs },
  pressed: { opacity: 0.6 },
  more: { ...type.headline, color: colors.buckram },
}));
