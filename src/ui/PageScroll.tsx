// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The scroll view for a screen under a see-through header (`floatingHeader` in `navigation.ts`):
 * its content starts below the title and scrolls up behind it. iPhone makes that room itself
 * (`contentInsetAdjustmentBehavior`); Android has no such thing, so the header's height, status
 * bar included, is added above the content. Screens under a solid header use a plain ScrollView.
 * Its scrolling clears the mist behind the dial (`mistScroll`); the page's own `onScroll` still runs.
 */
import React, { useContext } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { HeaderHeightContext } from '@react-navigation/elements';

import { MIST_THROTTLE, useMistScrollAt } from './mistScroll';

export function PageScroll({
  contentContainerStyle,
  onScroll,
  ...props
}: React.ComponentProps<typeof ScrollView>) {
  const mistAt = useMistScrollAt();
  // Read straight from the context: outside a navigator (a test) there is no header.
  const header = useContext(HeaderHeightContext) ?? 0;
  const room = Platform.OS === 'android' ? header : 0;
  const own: ViewStyle = StyleSheet.flatten(contentContainerStyle) ?? {};
  const top = own.paddingTop ?? own.paddingVertical ?? own.padding ?? 0;
  return (
    <ScrollView
      {...props}
      scrollEventThrottle={MIST_THROTTLE}
      onScroll={event => {
        mistAt(event.nativeEvent.contentOffset.y);
        onScroll?.(event);
      }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={
        room > 0 && typeof top === 'number'
          ? [contentContainerStyle, { paddingTop: top + room }]
          : contentContainerStyle
      }
    />
  );
}
