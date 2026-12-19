// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A profile's emoji, centred in the circle it sits in. Apple draws the ten at quite different
 * sizes (the moon small, the blossom large), so on iPhone each is evened out and centred; measured
 * 2026-12-19. Android's are drawn evenly already.
 */
import React from 'react';
import { Platform, StyleSheet, Text } from 'react-native';

import { emojiOf, isSymbolName } from '../domain/profile';
import type { ProfileSymbol, SymbolName } from '../domain/profile';

/** Scale, then how far to move right and down, as parts of the emoji's size. */
const APPLE_FIT: Record<SymbolName, [number, number, number]> = {
  book: [0.96, 0, 0.02],
  owl: [1.04, -0.01, 0],
  cat: [1, 0, -0.02],
  moon: [1.14, 0, 0],
  flame: [1, -0.01, 0],
  wave: [0.97, 0, -0.08],
  tea: [0.92, 0, -0.03],
  blossom: [0.9, 0, 0],
  rocket: [1.02, 0, -0.02],
  headphones: [1.1, 0, 0],
};

export function EmojiFace({
  symbol,
  size,
}: {
  symbol: ProfileSymbol;
  /** The emoji's own size, not its circle's. */
  size: number;
}) {
  const [scale, x, y] =
    Platform.OS === 'ios' && isSymbolName(symbol)
      ? APPLE_FIT[symbol]
      : [1, 0, 0];
  return (
    <Text
      allowFontScaling={false}
      style={[
        styles.emoji,
        {
          fontSize: size,
          transform: [
            { translateX: x * size },
            { translateY: y * size },
            { scale },
          ],
        },
      ]}
    >
      {emojiOf(symbol)}
    </Text>
  );
}

const styles = StyleSheet.create({ emoji: { textAlign: 'center' } });
