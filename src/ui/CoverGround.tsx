// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A cover's colour behind Reading now, while its middle book is one you own (1.2): to both sides of
 * the screen, and cut along the shelf's bend as a circle's painting is (`PaintingBackdrop`).
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { bendPath } from '../domain/shelf';

export function CoverGround({
  colour,
  foot,
}: {
  colour: string;
  /** How far the bend's ends lie above the foot, and how far it dips. */
  foot: { rise: number; dip: number };
}) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== box.width || height !== box.height)
          setBox({ width, height });
      }}
    >
      {box.width > 0 ? (
        <Svg width={box.width} height={box.height}>
          <Path
            testID="cover-ground"
            d={`${bendPath(box.width, box.height - foot.rise, foot.dip)} L ${
              box.width
            } 0 L 0 0 Z`}
            fill={colour}
          />
        </Svg>
      ) : null}
    </View>
  );
}
