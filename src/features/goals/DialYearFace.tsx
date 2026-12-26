// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The year on the dial's face (F22), in the button's colours turned round: light figures on the
 * accent. It opens from the centre over the icon, and the icon opens from the centre over it, with
 * no fade either way. With Reduce Motion they simply change places.
 */
import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ReduceMotion,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { shortYear } from '../../domain/goals';
import { CentreWipe } from '../../ui/CentreWipe';
import { ease } from '../../ui/motion';
import { makeStyles, sizes } from '../../ui/theme';

const WIPE = {
  duration: 500,
  easing: ease.inOut,
  reduceMotion: ReduceMotion.Never,
};

export function DialYearFace({
  year,
  children,
}: {
  /** Null for the icon's turn. */
  year: number | null;
  /** The icon, as the dial draws it. */
  children: ReactNode;
}) {
  const styles = useStyles();
  const still = useReducedMotion();
  const yearOpen = useSharedValue(year === null ? 0 : 1);
  const iconOpen = useSharedValue(0);
  /** The last year shown, kept while the icon opens over it; null once it is covered. */
  const [under, setUnder] = useState(year);

  useEffect(() => {
    if (year !== null) {
      setUnder(year);
      iconOpen.value = 0;
      yearOpen.value = still ? 1 : withTiming(1, WIPE);
      return;
    }
    const gone = () => {
      setUnder(null);
      yearOpen.value = 0;
      iconOpen.value = 0;
    };
    if (still || yearOpen.value === 0) gone();
    else
      iconOpen.value = withTiming(1, WIPE, done => {
        if (done) scheduleOnRN(gone);
      });
  }, [year, still, yearOpen, iconOpen]);

  if (under === null) return null;
  const size = sizes.dial;
  return (
    <View style={styles.face} pointerEvents="none" testID="dial-year">
      <CentreWipe open={yearOpen} width={size} height={size}>
        <YearDisc year={under} />
      </CentreWipe>
      {year === null ? (
        <CentreWipe open={iconOpen} width={size} height={size}>
          <View style={[styles.disc, styles.icon]}>{children}</View>
        </CentreWipe>
      ) : null}
    </View>
  );
}

/** The year on its disc, as large as the button. */
export function YearDisc({ year }: { year: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.disc, styles.year]}>
      <Text style={styles.figures} allowFontScaling={false}>
        {shortYear(year)}
      </Text>
    </View>
  );
}

const EDGE = StyleSheet.hairlineWidth * 2;
const useStyles = makeStyles((colors, type) => ({
  // Out over the dial's own border.
  face: {
    position: 'absolute',
    left: -EDGE,
    top: -EDGE,
    width: sizes.dial,
    height: sizes.dial,
  },
  disc: {
    width: sizes.dial,
    height: sizes.dial,
    borderRadius: sizes.dial / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  year: { backgroundColor: colors.buckram },
  icon: {
    backgroundColor: colors.leaf,
    borderWidth: EDGE,
    borderColor: colors.rule,
  },
  figures: { ...type.yearDial, color: colors.onAccent },
}));
