// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The page scanner's dial (1.1, user's design 2026-12-20): Log reading's page ring with one row of
 * buttons under it. It rolls up from the bottom edge, turning onto the number that was read, and
 * rolls back down when it leaves. Turn it, or tap the number to type it: the ring then rides up on
 * the keyboard. While text is edited the whole dial sinks behind the keyboard. The page above never
 * moves for it.
 */
import React, { useContext, useRef } from 'react';
import type { ReactNode } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { DISC, PAGE_DIAL, discRadius, pageDialHeight } from '../../domain/disc';
import {
  discRings,
  makeStyles,
  opacity,
  radius as radii,
  sizes,
  spacing,
  tabular,
  useColors,
} from '../../ui/theme';
import { Band, Ring, useDiscRoll } from '../log/DiscRing';

const noop = () => {};

export function PageDial({
  shown,
  onGone,
  value,
  none,
  max,
  unit,
  typing,
  sinks,
  onChange,
  onType,
  children,
}: {
  shown: boolean;
  /** It has rolled away. */
  onGone: () => void;
  /** The number on the dial; with `none`, where it waits. */
  value: number;
  /** No number was read and none was chosen yet. */
  none: boolean;
  max: number;
  /** After the number, such as "of 435". */
  unit: string | null;
  /** What is being typed for the number, while it is. */
  typing: {
    text: string;
    onChangeText: (text: string) => void;
    onSubmit: () => void;
  } | null;
  /** Text on the page is being edited, so the keyboard covers the dial. */
  sinks: boolean;
  onChange: (value: number) => void;
  onType: () => void;
  /** The buttons. */
  children: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { width } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  const { ring, whole } = pageDialHeight(width, insets?.bottom ?? 0);
  const radius = discRadius(width);
  const roll = useDiscRoll(shown, whole, { onGone });
  const keyboard = useReanimatedKeyboardAnimation();
  // Kept after typing ends, so the dial comes down with the keyboard instead of jumping behind it.
  const lifted = useRef(false);
  if (typing) lifted.current = true;
  else if (sinks) lifted.current = false;
  const lifts = lifted.current;

  /** Up on the keyboard and its bar with the number, else down behind it. */
  const keyboardStyle = useAnimatedStyle(() => {
    const up = -keyboard.height.value;
    const rise = Math.max(0, up + KEYBOARD_BAR + ring - whole);
    return {
      transform: [
        {
          translateY: lifts
            ? -rise * keyboard.progress.value
            : whole * keyboard.progress.value,
        },
      ],
    };
  });

  return (
    <Animated.View style={[{ height: whole }, keyboardStyle]}>
      <Animated.View
        style={[styles.dial, { height: whole }, roll.style]}
        testID="page-dial"
      >
        <Svg
          width={width}
          height={whole}
          style={styles.fill}
          pointerEvents="none"
        >
          <Circle
            cx={width / 2}
            cy={radius}
            r={radius}
            fill={colors.leaf}
            stroke={colors.rule}
            strokeWidth={1}
          />
          <Band
            cx={width / 2}
            cy={radius}
            outer={radius}
            height={DISC.rows.pages}
            opacity={discRings.pagesTint}
          />
        </Svg>
        <View style={[styles.ring, none && styles.waiting]}>
          <Ring
            testID="scanned-page"
            label={none ? 'Page, none found' : `Page ${value}`}
            value={value}
            min={1}
            max={max}
            top={0}
            height={DISC.rows.pages}
            radius={radius - DISC.rows.pages / 2}
            width={width}
            onChange={typing ? noop : onChange}
            spin={roll.spin}
          />
        </View>
        <View style={styles.readout} pointerEvents="box-none">
          {typing ? (
            <TextInput
              accessibilityLabel="Page"
              value={typing.text}
              onChangeText={typing.onChangeText}
              onSubmitEditing={typing.onSubmit}
              keyboardType="number-pad"
              returnKeyType="done"
              autoFocus
              selectTextOnFocus
              maxLength={4}
              maxFontSizeMultiplier={1.2}
              selectionColor={colors.buckram}
              style={[styles.number, styles.field]}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                none ? 'No page number. Type it' : `Type the page, ${value}`
              }
              hitSlop={8}
              onPress={onType}
              style={styles.tap}
            >
              <Text
                style={none ? styles.none : styles.number}
                maxFontSizeMultiplier={1.4}
              >
                {none ? 'No page number' : value}
              </Text>
            </Pressable>
          )}
          {unit && !none ? (
            <Text style={styles.unit} maxFontSizeMultiplier={1.4}>
              {unit}
            </Text>
          ) : null}
        </View>
        <View style={[styles.buttons, { top: ring + PAGE_DIAL.gap }]}>
          {children}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** The height of the bar over the keyboard, with Cancel and Done. */
export const KEYBOARD_BAR = sizes.minTap;

const useStyles = makeStyles((colors, type) => ({
  dial: { overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0 },
  ring: { position: 'absolute', left: 0, right: 0, top: 0, height: 40 },
  waiting: { opacity: opacity.disabled },
  readout: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: DISC.rows.pages,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  tap: { justifyContent: 'center', minHeight: 28 },
  number: { ...type.title3, ...tabular, color: colors.ink },
  field: {
    minWidth: 64,
    height: 34,
    paddingVertical: 0,
    paddingHorizontal: spacing.sm,
    textAlign: 'center',
    backgroundColor: colors.leaf,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: colors.buckram,
  },
  none: { ...type.headline, color: colors.ink },
  unit: { ...type.footnote, ...tabular, color: colors.ink },
  buttons: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
  },
}));
