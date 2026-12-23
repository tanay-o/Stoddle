// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The gentle bend that closes Reading now on Log (0.9.2): a `rule` hairline that dips in the
 * middle like the shelf above it, edge to edge, with the next pile's shelf right under it. Since
 * 1.2 a soft shadow falls under it, as if the shelf had depth: hairlines along the same curve, each
 * fainter than the one above, so it follows the bend and looks the same on both platforms.
 */
import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { bendPath } from '../../domain/shelf';
import { makeStyles, shelfBend, spacing, useColors } from '../../ui/theme';

export function ShelfBend() {
  const colors = useColors();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const { dip, shadow } = shelfBend;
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
          {Array.from({ length: shadow }, (_, i) => (
            <Path
              key={i}
              testID="bend-shadow"
              d={bendPath(width, i + 1.5, dip)}
              stroke={colors.bendShade}
              strokeOpacity={(1 - i / shadow) ** 2}
              strokeWidth={1}
              fill="none"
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
