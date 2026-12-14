// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The gentle bend that closes Reading now on Log (0.9.2): a `rule` hairline that dips in the
 * middle like the shelf above it, edge to edge, with the next pile's shelf right under it.
 */
import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeStyles, shelfBend, spacing, useColors } from '../../ui/theme';

export function ShelfBend() {
  const colors = useColors();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const { dip, height } = shelfBend;
  return (
    <View
      testID="reading-now-bend"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.bend}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Path
            d={`M0 1 Q ${width / 2} ${1 + 2 * dip} ${width} 1`}
            stroke={colors.rule}
            strokeWidth={1}
            fill="none"
          />
        </Svg>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  bend: {
    height: shelfBend.height,
    marginHorizontal: -spacing.md,
    marginVertical: -spacing.sm,
  },
}));
