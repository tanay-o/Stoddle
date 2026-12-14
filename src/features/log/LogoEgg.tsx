// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The logo at the top of Log, with an Easter egg: three quick taps show the app's name in
 * blackletter under it for a moment. The name floats over the page, so nothing moves.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';

import { haptics } from '../../ui/haptics';
import { duration } from '../../ui/motion';
import { makeStyles, sizes } from '../../ui/theme';

const TAPS = 3;
/** The longest pause between two taps that still counts them together. */
const TAP_GAP_MS = 600;
const SHOWN_MS = 2000;

export function LogoEgg() {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(false);
  const taps = useRef({ count: 0, at: 0 });

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  function tap() {
    const now = Date.now();
    const { count, at } = taps.current;
    const next = now - at <= TAP_GAP_MS ? count + 1 : 1;
    taps.current = { count: next === TAPS ? 0 : next, at: now };
    if (next === TAPS && !shown) {
      haptics.egg();
      setShown(true);
    }
  }

  return (
    <View style={styles.box}>
      {/* Not a button to a screen reader: the logo is still just the logo. */}
      <Pressable
        testID="log-logo"
        accessible={false}
        hitSlop={(sizes.minTap - sizes.headerLogoCompact) / 2}
        onPress={tap}
      >
        <Image
          source={require('../../ui/assets/logo.png')}
          style={styles.logo}
          accessibilityLabel="Stoddle"
          accessibilityIgnoresInvertColors
        />
      </Pressable>
      {shown && (
        <Animated.View
          pointerEvents="none"
          entering={
            reduceMotion ? undefined : FadeIn.duration(duration.standard)
          }
          exiting={
            reduceMotion ? undefined : FadeOut.duration(duration.standard)
          }
          style={styles.below}
          // It only repeats the logo's label.
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={styles.name}>Stoddle</Text>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  // Above what follows, so the name draws over the Reading now heading's row.
  box: { alignItems: 'center', zIndex: 1 },
  logo: {
    width: sizes.headerLogoCompact,
    height: sizes.headerLogoCompact,
    tintColor: colors.logo,
  },
  below: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  name: { ...type.blackletterSmall, color: colors.ink },
}));
