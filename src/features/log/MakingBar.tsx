// SPDX-License-Identifier: AGPL-3.0-or-later
/** The bar over a page or a note being made (1.2, F24): Back, its name, then Undo and Redo, or a word. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { BackButton } from '../../ui/BackButton';
import { RedoIcon, UndoIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';

export interface Undoes {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function MakingBar({
  title,
  onBack,
  undoes,
  word = null,
}: {
  title: string;
  onBack: () => void;
  /** Null where there is nothing to undo; the title stays in the middle. */
  undoes: Undoes | null;
  /** In their place: Skip, or Done. */
  word?: { title: string; onPress: () => void } | null;
}) {
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        <BackButton onPress={onBack} />
      </View>
      <Text
        style={styles.title}
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        maxFontSizeMultiplier={1.4}
      >
        {title}
      </Text>
      <View style={[styles.side, styles.right]}>
        {word && (
          <Pressable
            accessibilityRole="button"
            onPress={word.onPress}
            hitSlop={{ left: spacing.md }}
            style={styles.wordIn}
          >
            <Text style={styles.word} maxFontSizeMultiplier={1.4}>
              {word.title}
            </Text>
          </Pressable>
        )}
        {undoes && (
          <>
            <Step
              label="Undo"
              disabled={!undoes.canUndo}
              onPress={undoes.undo}
            />
            <Step
              label="Redo"
              disabled={!undoes.canRedo}
              onPress={undoes.redo}
            />
          </>
        )}
      </View>
    </View>
  );
}

const STEPS = { Undo: UndoIcon, Redo: RedoIcon };

function Step({
  label,
  disabled,
  onPress,
}: {
  label: keyof typeof STEPS;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const Sign = STEPS[label];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.step, disabled && styles.off]}
    >
      <Sign color={colors.buckram} size={sizes.rowIcon} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  bar: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  // Both sides are as wide, so the title is in the middle.
  side: { width: sizes.minTap * 2, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  title: {
    ...type.navTitle,
    color: colors.ink,
    flex: 1,
    textAlign: 'center',
  },
  step: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordIn: { minHeight: sizes.minTap, justifyContent: 'center' },
  word: { ...type.headline, color: colors.buckram },
  off: { opacity: 0.3 },
}));
