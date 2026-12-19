// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The name of what the thumb points at on the open dial. It sits above everything the dial opens,
 * so the hand never covers it. On a tab it is the tab's name; on one of a tab's own gems it is the
 * gem's name, with the tab's smaller over it. Screen readers hear the dial and its gems instead.
 */
import React from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { duration } from '../ui/motion';
import { makeStyles } from '../ui/theme';

export function DialReadout({
  tab,
  gem = null,
}: {
  tab: string;
  gem?: string | null;
}) {
  const styles = useStyles();
  const name = gem ?? tab;
  // Each line is keyed by its words, so one name cross-fades into the next in the same spot, and
  // the tab's stays put while the thumb moves between its gems.
  return (
    <View style={styles.box}>
      {gem === null ? null : (
        <Animated.Text
          key={`tab ${tab}`}
          entering={FadeIn.duration(duration.quick)}
          exiting={FadeOut.duration(duration.quick)}
          accessible={false}
          numberOfLines={1}
          testID="dial-readout-tab"
          style={styles.tab}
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
        testID="dial-readout-name"
        style={styles.name}
      >
        {name}
      </Animated.Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => {
  const line = {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: colors.onDim,
  } as const;
  return {
    box: {
      height: Number(type.title2.lineHeight) + Number(type.subhead.lineHeight),
    },
    tab: { ...type.subhead, ...line, bottom: type.title2.lineHeight },
    name: { ...type.title2, ...line, bottom: 0 },
  };
});
