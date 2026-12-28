// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One choice on a setup page, on a card of its own with air round it (the approved pictures,
 * 2026-12-26). With `selected` it is one of a set, with a round mark at its end; without, it opens
 * something and has a chevron. `small` is for a longer set: lower cards, and a plain tick.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CheckIcon, ChevronRightIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export function SetupCards({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.cards}>{children}</View>;
}

export function SetupCard({
  title,
  subtitle,
  left,
  selected,
  small = false,
  accessibilityLabel,
  onPress,
}: {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  selected?: boolean;
  small?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const choice = selected !== undefined;
  return (
    <Pressable
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={choice || !accessibilityLabel ? subtitle : undefined}
      accessibilityState={choice ? { checked: selected, selected } : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        small && styles.small,
        selected && styles.chosen,
        pressed && styles.pressed,
      ]}
    >
      {left}
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {choice && small ? (
        selected ? (
          <CheckIcon color={colors.buckram} size={sizes.searchIcon} />
        ) : null
      ) : choice ? (
        <View style={[styles.mark, selected && styles.marked]}>
          {selected ? (
            <CheckIcon color={colors.onAccent} size={16} strokeWidth={2.6} />
          ) : null}
        </View>
      ) : (
        <ChevronRightIcon color={colors.faded} size={sizes.rowIcon} />
      )}
    </Pressable>
  );
}

const MARK = 26;
const useStyles = makeStyles((colors, type) => ({
  cards: { gap: 10 },
  card: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radius.bubble,
    borderWidth: 1.5,
    // Always there, so choosing one moves nothing.
    borderColor: colors.leaf,
    backgroundColor: colors.leaf,
  },
  small: { minHeight: 52, paddingVertical: spacing.sm },
  chosen: { borderColor: colors.buckram },
  pressed: { backgroundColor: colors.pressed },
  words: { flex: 1, gap: 2 },
  title: { ...type.headline, color: colors.ink },
  subtitle: { ...type.subhead, color: colors.faded },
  mark: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    borderWidth: 2,
    borderColor: colors.faded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marked: { borderColor: colors.buckram, backgroundColor: colors.buckram },
}));
