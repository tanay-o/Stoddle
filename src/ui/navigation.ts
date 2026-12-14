// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { DarkTheme, DefaultTheme } from '@react-navigation/native';
import type { Theme } from '@react-navigation/native';
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { HeaderBack } from './HeaderButton';
import { duration, ease } from './motion';

import { useColors, useType } from './theme';
import type { Palette, TypeScale } from './theme';

/** Pushed screens slide in from the right, with the back swipe, the same on iPhone and Android. */
export const PUSH_OPTIONS = {
  animation: 'slide_from_right',
  gestureEnabled: true,
  fullScreenGestureEnabled: true,
} as const satisfies NativeStackNavigationOptions;

/** Changing tabs is a quick cross-fade, with no slide. */
export const TAB_FADE = {
  animation: 'fade',
  transitionSpec: {
    animation: 'timing',
    config: { duration: duration.standard, easing: ease.out },
  },
} as const satisfies BottomTabNavigationOptions;

/**
 * No bar anywhere: the header is see-through on both platforms, with the title and buttons floating
 * over the screen, and a picture or banner runs to the very top. A scrolling screen starts below the
 * title (its scroll view takes `contentInsetAdjustmentBehavior="automatic"`); the only help the
 * status bar gets is the faint veil in `TopFade`. The status bar text is set here, because with a
 * view-controller-based status bar the native stack decides it.
 */
function floatingHeader(colors: Palette): NativeStackNavigationOptions {
  return {
    headerTransparent: true,
    headerBlurEffect: 'none',
    headerStyle: { backgroundColor: 'transparent' },
    statusBarStyle: colors.statusBar === 'light-content' ? 'light' : 'dark',
    statusBarTranslucent: true,
  };
}

/** Back in its quiet round, wherever the stack can go back. */
function StackBack() {
  const navigation = useNavigation();
  return React.createElement(HeaderBack, {
    onPress: () => navigation.goBack(),
  });
}

/**
 * Header buttons draw their own quiet round (`HeaderButton`), so the system's shared glass behind
 * bar items is off: one round, the same on iPhone and Android.
 */
const HEADER_BUTTONS = {
  headerBackVisible: false,
  headerLeft: ({ canGoBack }: { canGoBack?: boolean }) =>
    canGoBack ? React.createElement(StackBack) : null,
  headerLeftBackgroundVisible: false,
  headerRightBackgroundVisible: false,
} satisfies NativeStackNavigationOptions;

function build(colors: Palette, type: TypeScale) {
  /**
   * Forms and cameras, whose content can't run under the title: a header the very colour of the
   * page, with no border, so it reads as no bar at all. (Chats float instead; see `CircleChatScreen`.)
   */
  const floating = floatingHeader(colors);
  const solid: NativeStackNavigationOptions = {
    ...floating,
    headerTransparent: false,
    headerStyle: { backgroundColor: colors.paper },
  };
  const base = colors.statusBar === 'light-content' ? DarkTheme : DefaultTheme;
  /** `card` is a leaf surface; stack headers set their own colour below. */
  const theme: Theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.buckram,
      background: colors.paper,
      card: colors.leaf,
      text: colors.ink,
      border: colors.rule,
      notification: colors.buckram,
    },
  };

  /** Header titles are "the book", so they are set in the book font. */
  const headerTitleStyle = {
    color: colors.ink,
    fontFamily: type.navTitle.fontFamily,
    fontSize: type.navTitle.fontSize,
  };

  /** One header style for every stack: a centred book-font title and a back arrow only, on the same paper as the screen. */
  const stackScreenOptions: NativeStackNavigationOptions = {
    headerTitleAlign: 'center',
    headerBackButtonDisplayMode: 'minimal',
    headerTintColor: colors.buckram,
    headerTitleStyle,
    headerShadowVisible: false,
    contentStyle: { backgroundColor: colors.paper },
    ...PUSH_OPTIONS,
    ...HEADER_BUTTONS,
    ...floating,
  };

  return { theme, headerTitleStyle, stackScreenOptions, solidHeader: solid };
}

const built = new Map<Palette, Map<TypeScale, ReturnType<typeof build>>>();

/** The navigation theme and header styles for the current palette and book font. */
export function useNavigationStyles() {
  const colors = useColors();
  const type = useType();
  let byType = built.get(colors);
  if (!byType) {
    byType = new Map();
    built.set(colors, byType);
  }
  let styles = byType.get(type);
  if (!styles) {
    styles = build(colors, type);
    byType.set(type, styles);
  }
  return styles;
}
