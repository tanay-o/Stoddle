// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The one very faint paper veil over the top of every screen, drawn once above the navigator. It
 * is there only so the clock and battery stay readable over a picture or scrolled text: no bar,
 * no hard edge, thinning to nothing a little below the status bar. Stacked bands, no gradient
 * package. It never takes touches.
 */
import React, { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { useColors } from './theme';

/** How far the veil runs on below the status bar. */
const FADE = 8;
const STEPS = 12;
/** The veil's strength at the very top. */
const STRENGTH = 0.55;

export function TopFade({ colour }: { colour?: string }) {
  const colors = useColors();
  // No provider (a test rendering one screen): no status bar to cover.
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const fill = colour ?? colors.paper;
  const total = top + FADE;
  const band = total / STEPS;
  return (
    <View pointerEvents="none" style={[styles.fade, { height: total }]}>
      {Array.from({ length: STEPS }, (_, i) => (
        <View
          key={i}
          style={{
            height: band,
            backgroundColor: fill,
            opacity: STRENGTH * (1 - i / STEPS),
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, left: 0, right: 0 },
});
