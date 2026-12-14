// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One line of text. When it is too wide for its line it does not wrap or cut off: after a rest it
 * scrolls slowly to its end, rests, and scrolls back, over and over. Under Reduce Motion it is cut
 * off with an ellipsis instead. Screen readers always get the whole text, as it is never cut.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { MARQUEE_PAUSE_MS, marqueeMs, marqueeTravel } from '../domain/marquee';

export function Marquee({
  children,
  style,
  containerStyle,
  align = 'center',
  header,
}: {
  children: string;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  align?: 'center' | 'left';
  /** Read as a heading. */
  header?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [box, setBox] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const travel = box > 0 ? marqueeTravel(textWidth, box) : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(x);
    x.value = 0;
    if (travel === 0 || reduceMotion) return;
    const ms = marqueeMs(travel);
    const easing = Easing.inOut(Easing.quad);
    x.value = withRepeat(
      withSequence(
        withDelay(
          MARQUEE_PAUSE_MS,
          withTiming(-travel, { duration: ms, easing }),
        ),
        withDelay(MARQUEE_PAUSE_MS, withTiming(0, { duration: ms, easing })),
      ),
      -1,
    );
    return () => cancelAnimation(x);
  }, [travel, reduceMotion, x, children]);

  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  if (reduceMotion) {
    return (
      <View style={containerStyle}>
        <Text
          style={[style, { textAlign: align }]}
          numberOfLines={1}
          accessibilityRole={header ? 'header' : undefined}
        >
          {children}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[styles.box, containerStyle]}
      onLayout={event => setBox(event.nativeEvent.layout.width)}
    >
      <ScrollView
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          travel === 0 && align === 'center' && styles.centred,
        ]}
      >
        <Animated.View style={moving}>
          <Text
            style={style}
            numberOfLines={1}
            accessibilityRole={header ? 'header' : undefined}
            onLayout={event => setTextWidth(event.nativeEvent.layout.width)}
          >
            {children}
          </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', overflow: 'hidden' },
  content: { flexGrow: 1 },
  centred: { justifyContent: 'center' },
});
