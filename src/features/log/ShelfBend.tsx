// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The gentle bend that closes Reading now on Log (0.9.2): a `rule` hairline that dips in the
 * middle like the shelf above it, edge to edge, with the next pile's shelf right under it. Since
 * 1.2 a soft shadow falls under it, as if the shelf had depth. A gradient can't follow a curve, so
 * it is faint layers that all hang from the line and reach down different ways: they overlap rather
 * than meet, which would show as stripes.
 */
import React, { useState } from 'react';
import { View, useColorScheme } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { bendPath } from '../../domain/shelf';
import { makeStyles, shelfBend, spacing, useColors } from '../../ui/theme';

export function ShelfBend() {
  const colors = useColors();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const { dip, strength } = shelfBend;
  const dark = useColorScheme() === 'dark';
  // Each layer's share, so that all of them together, at the line, come to `strength`.
  const layer =
    1 - (1 - (dark ? strength.dark : strength.light)) ** (1 / LAYERS.length);
  return (
    <View
      testID="reading-now-bend"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.bend}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg width={width} height={BOX}>
          {LAYERS.map(reach => (
            <Path
              key={reach}
              testID="bend-shadow"
              d={`${bendPath(width, 1, dip)} v ${reach} Q ${width / 2} ${
                1 + reach + 2 * dip
              } 0 ${1 + reach} Z`}
              fill={colors.bendShade}
              fillOpacity={layer}
            />
          ))}
          <Path
            d={bendPath(width, 1, dip)}
            stroke={colors.rule}
            strokeWidth={1}
            fill="none"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * How far down each layer of the shadow reaches, longest first: closer together near the line, so
 * the shadow falls off fast and then trails away.
 */
const LAYERS = Array.from(
  { length: 12 },
  (_, i) => shelfBend.shadow * (1 - Math.sqrt((i + 0.5) / 12)),
);

/** Room for the shadow under the bend's lowest point, taken back below so nothing moves. */
const BOX = Math.max(
  shelfBend.height,
  1 + shelfBend.dip + shelfBend.shadow + 1,
);

const useStyles = makeStyles(() => ({
  bend: {
    height: BOX,
    marginHorizontal: -spacing.md,
    marginTop: -spacing.sm,
    marginBottom: shelfBend.height - BOX - spacing.sm,
  },
}));
