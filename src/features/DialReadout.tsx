// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The name of what the thumb points at on the open dial. It sits above everything the dial opens,
 * so the hand never covers it. On a tab it is the tab's name; on one of a tab's own gems it is the
 * gem's name, with the tab's smaller over it. Screen readers hear the dial and its gems instead.
 */
import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { duration } from '../ui/motion';
import { makeStyles, type } from '../ui/theme';

/** The name grows this far with the phone's text size: further, and long ones are cut short. */
export const READOUT_MAX_SCALE = 1.5;

const NAME = Number(type.title2.lineHeight);
const TAB = Number(type.subhead.lineHeight);

/** How much the name and the tab's over it are scaled, and how tall they stand together. */
export function readoutSize(fontScale: number): {
  scale: number;
  height: number;
} {
  const scale = Math.min(fontScale, READOUT_MAX_SCALE);
  return { scale, height: (NAME + TAB) * scale };
}

export function DialReadout({
  tab,
  gem = null,
}: {
  tab: string;
  gem?: string | null;
}) {
  const styles = useStyles();
  const { scale, height } = readoutSize(useWindowDimensions().fontScale);
  const name = gem ?? tab;
  // Each line is keyed by its words, so one name cross-fades into the next in the same spot, and
  // the tab's stays put while the thumb moves between its gems.
  return (
    <View style={{ height }}>
      {gem === null ? null : (
        <Animated.Text
          key={`tab ${tab}`}
          entering={FadeIn.duration(duration.quick)}
          exiting={FadeOut.duration(duration.quick)}
          accessible={false}
          numberOfLines={1}
          maxFontSizeMultiplier={READOUT_MAX_SCALE}
          testID="dial-readout-tab"
          style={[styles.tab, { bottom: NAME * scale }]}
        >
          {tab}
        </Animated.Text>
      )}
      <Animated.Text
        key={`name ${name}`}
        entering={FadeIn.duration(duration.quick)}
        exiting={FadeOut.duration(duration.quick)}
        accessible={false}
        numberOfLines={1}
        maxFontSizeMultiplier={READOUT_MAX_SCALE}
        testID="dial-readout-name"
        style={styles.name}
      >
        {name}
      </Animated.Text>
    </View>
  );
}

const useStyles = makeStyles(colors => {
  const line = {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: colors.onDim,
  } as const;
  return {
    tab: { ...type.subhead, ...line },
    name: { ...type.title2, ...line, bottom: 0 },
  };
});
