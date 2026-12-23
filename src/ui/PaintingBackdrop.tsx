// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle's painting filling its parent (0.11.1), placed on the circle's focus for this view
 * (`domain/paintingPlace`), never blurred. With `foot`, behind Reading now, it also lies under a wash
 * of paper so text over it reads, runs crisp to both sides, and its foot is cut along the shelf's
 * bend (1.2); the top runs on under the status bar. The parent decides the size and clips nothing: the
 * backdrop clips itself.
 */
import React, { useState } from 'react';
import { Image, StyleSheet, View, useColorScheme } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { coverRect } from '../domain/paintingPlace';
import type { Focus } from '../domain/paintingPlace';
import { bendPath } from '../domain/shelf';
import { backgroundPicture, backgroundSize } from './circleBackgrounds';
import { painting, useColors } from './theme';

export function PaintingBackdrop({
  id,
  focus,
  foot,
  style,
  testID,
}: {
  /** The painting's number; nothing is drawn for one this version doesn't have. */
  id: number;
  focus: Focus;
  /** The bend that cuts its foot: how far its ends lie above the foot, and how far it dips. */
  foot?: { rise: number; dip: number };
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const colors = useColors();
  const dark = useColorScheme() === 'dark';
  const [box, setBox] = useState({ width: 0, height: 0 });
  const picture = backgroundPicture(id);
  if (!picture) return null;
  const placed = coverRect(box, backgroundSize(id), focus);
  const wash = dark ? painting.wash.dark : painting.wash.light;
  // The paper runs a little past the foot, clipped away: iOS drew a dark hairline where an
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
      {foot && box.width > 0 ? (
        <Svg width={box.width} height={tall} style={styles.over}>
          <Rect
            testID="painting-wash"
            width={box.width}
            height={tall}
            fill={colors.paper}
            fillOpacity={wash}
          />
          <Path
            testID="painting-foot"
            d={`${bendPath(box.width, box.height - foot.rise, foot.dip)} L ${
              box.width
            } ${tall} L 0 ${tall} Z`}
            fill={colors.paper}
          />
        </Svg>
      ) : null}
    </View>
  );
}

/** How far, in points, the paper runs on below the backdrop, where it is clipped. */
const FOOT_BLEED = 4;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  over: { position: 'absolute', left: 0, top: 0 },
  image: { position: 'absolute' },
});
