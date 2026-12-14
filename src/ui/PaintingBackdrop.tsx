// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle's painting filling its parent (0.11.1), placed on the circle's focus for this view
 * (`domain/paintingPlace`), never blurred. With `feather` it also lies under a wash of paper so text
 * over it reads, and fades into the paper at its sides and foot, so it never ends on a hard edge;
 * the top runs on under the status bar. The parent decides the size and clips nothing: the
 * backdrop clips itself.
 */
import React, { useState } from 'react';
import { Image, StyleSheet, View, useColorScheme } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { coverRect } from '../domain/paintingPlace';
import type { Focus } from '../domain/paintingPlace';
import { backgroundPicture, backgroundSize } from './circleBackgrounds';
import { painting, useColors } from './theme';

export function PaintingBackdrop({
  id,
  focus,
  feather = false,
  style,
  testID,
}: {
  /** The painting's number; nothing is drawn for one this version doesn't have. */
  id: number;
  focus: Focus;
  feather?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const colors = useColors();
  const dark = useColorScheme() === 'dark';
  const [box, setBox] = useState({ width: 0, height: 0 });
  const picture = backgroundPicture(id);
  if (!picture) return null;
  const placed = coverRect(box, backgroundSize(id), focus);
  const edge = Math.min(painting.feather, box.width / 4, box.height / 4);
  const wash = dark ? painting.wash.dark : painting.wash.light;
  // The feather runs a little past the foot, clipped away: iOS drew a dark hairline where an
  // SVG ending on a fractional height met the image (seen on an iPhone).
  const tall = box.height + FOOT_BLEED;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, style]}
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== box.width || height !== box.height)
          setBox({ width, height });
      }}
    >
      {box.width > 0 ? (
        <Image
          testID="painting-image"
          source={picture}
          resizeMode="cover"
          style={[
            styles.image,
            {
              left: placed.left,
              top: placed.top,
              width: placed.width,
              height: placed.height,
            },
          ]}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {feather && box.width > 0 ? (
        <Svg
          testID="painting-feather"
          width={box.width}
          height={tall}
          style={styles.feather}
        >
          <Defs>
            <LinearGradient id="paintLeft" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={colors.paper} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.paper} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="paintRight" x1="1" y1="0" x2="0" y2="0">
              <Stop offset="0" stopColor={colors.paper} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.paper} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id="paintFoot" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor={colors.paper} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.paper} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect
            width={box.width}
            height={tall}
            fill={colors.paper}
            fillOpacity={wash}
          />
          <Rect width={edge} height={tall} fill="url(#paintLeft)" />
          <Rect
            x={box.width - edge}
            width={edge}
            height={tall}
            fill="url(#paintRight)"
          />
          <Rect
            y={box.height - edge * 2}
            width={box.width}
            height={edge * 2}
            fill="url(#paintFoot)"
          />
          <Rect
            y={box.height - 1}
            width={box.width}
            height={FOOT_BLEED + 1}
            fill={colors.paper}
          />
        </Svg>
      ) : null}
    </View>
  );
}

/** How far, in points, the feather's paper runs on below the backdrop, where it is clipped. */
const FOOT_BLEED = 4;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  feather: { position: 'absolute', left: 0, top: 0 },
  image: { position: 'absolute' },
});
