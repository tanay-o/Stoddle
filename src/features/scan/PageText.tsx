// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The text of a scanned page (1.2, F23): one field, to type in and select from with the phone's own
 * handles and menu, and the row over the keyboard with what can be done with the selection. A kept
 * quote is edited in the same field.
 */
import React from 'react';
import type { ComponentRef, Ref } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { wordsOf } from '../../domain/pageText';
import { Button } from '../../ui/Button';
import { HideKeyboardIcon } from '../../ui/icons';
import { makeStyles, radius, sizes, spacing, useColors } from '../../ui/theme';

export type PageField = ComponentRef<typeof TextInput>;

export interface TextRange {
  start: number;
  end: number;
}
export const NO_RANGE: TextRange = { start: 0, end: 0 };

/** What is selected: its text, and the word when it is only one. */
export function picked(
  text: string,
  { start, end }: TextRange,
): { quote: string; word: string | null } {
  const quote = text.slice(start, end).trim();
  const words = wordsOf(quote);
  const one = words.length === 1 && !/\s/.test(quote);
  return { quote, word: one ? words[0]! : null };
}

export function PageText({
  ref,
  label = 'Page text',
  value,
  onChangeText,
  onSelect,
  onFocus,
  onBlur,
}: {
  ref?: Ref<PageField>;
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  onSelect?: (range: TextRange) => void;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <TextInput
      ref={ref}
      accessibilityLabel={label}
      multiline
      scrollEnabled={false}
      // The book's own words stay as printed.
      autoCorrect={false}
      spellCheck={false}
      value={value}
      onChangeText={onChangeText}
      onSelectionChange={event => onSelect?.(event.nativeEvent.selection)}
      onFocus={onFocus}
      onBlur={onBlur}
      // Android fills the selection with this colour as it is; iPhone makes it see-through.
      selectionColor={Platform.select({
        android: colors.buckramSoft,
        default: colors.buckram,
      })}
      cursorColor={colors.buckram}
      selectionHandleColor={colors.buckram}
      style={styles.text}
    />
  );
}

/** What can be done with the selection. */
export function PickedActions({
  word,
  compact = false,
  onQuote,
  onWord,
}: {
  word: string | null;
  compact?: boolean;
  onQuote: () => void;
  onWord: (thenLookUp: boolean) => void;
}) {
  return (
    <>
      {word ? (
        <>
          <Button
            title="Save Word"
            variant="plain"
            compact={compact}
            onPress={() => onWord(false)}
          />
          <Button
            title="Look Up"
            variant="plain"
            compact={compact}
            onPress={() => onWord(true)}
          />
        </>
      ) : null}
      <Button title="Keep Quote" compact={compact} onPress={onQuote} />
    </>
  );
}

/** The height of the row over the keyboard. */
export const TEXT_BAR = sizes.minTap + spacing.row;

export function TextBar({
  says,
  wrong = false,
  onHide,
  children,
}: {
  /** In place of the buttons. */
  says: string | null;
  wrong?: boolean;
  onHide: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.bar}>
      {says === null ? (
        <View style={styles.actions}>{children}</View>
      ) : (
        <Text
          style={[styles.says, wrong && styles.wrong]}
          numberOfLines={2}
          maxFontSizeMultiplier={1.4}
          accessibilityLiveRegion="polite"
        >
          {says}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hide the keyboard"
        onPress={onHide}
        style={styles.hide}
      >
        <HideKeyboardIcon color={colors.buckram} size={sizes.rowIcon} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  text: {
    ...type.bodySerif,
    color: colors.ink,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.md,
    paddingTop: spacing.md,
    textAlignVertical: 'top',
    // Android pads the first and last line otherwise.
    includeFontPadding: false,
  },
  bar: {
    minHeight: TEXT_BAR,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xs,
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.rule,
  },
  actions: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  says: {
    ...type.footnote,
    color: colors.faded,
    flex: 1,
    paddingLeft: spacing.sm,
  },
  wrong: { color: colors.danger },
  hide: {
    width: sizes.minTap,
    height: sizes.minTap,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
