// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A quick fall of confetti over the whole screen, in the theme's own colours: the accent, gilt
 * and two bindings. It never takes a touch. With Reduce Motion on, nothing falls.
 */
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { CONFETTI_MS, confettiPieces } from '../domain/celebrations';
import type { ConfettiPiece } from '../domain/celebrations';
import { bindings, useColors } from './theme';

const PIECES = 36;

interface Props {
  /** Each new value lets one burst fall; 0 shows nothing. */
  burst: number;
  /** How many pieces fall; an unlock's tier sets fewer or more. */
  pieces?: number;
  /** Only gilt and the accent, for a Rare or Legendary unlock. */
  gilt?: boolean;
}

export function Confetti({
  burst,
  pieces: count = PIECES,
  gilt = false,
}: Props) {
  const reduceMotion = useReducedMotion();
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const progress = useSharedValue(1);
  const palette = useMemo(
    () =>
      gilt
        ? [colors.gilt, colors.buckram, colors.gilt]
        : [
            colors.buckram,
            colors.gilt,
            bindings.oxblood.light,
            bindings.moss.light,
          ],
    [colors.buckram, colors.gilt, gilt],
  );
  const pieces = useMemo(
    () => confettiPieces(burst * 7919, count, palette.length),
    [burst, count, palette.length],
  );

  useEffect(() => {
    if (burst === 0 || reduceMotion) return;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: CONFETTI_MS,
      easing: Easing.out(Easing.quad),
    });
  }, [burst, reduceMotion, progress]);

  if (burst === 0 || reduceMotion) return null;
  return (
    <View
      testID="confetti"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {pieces.map((piece, i) => (
        <Piece
          key={`${burst}-${i}`}
          piece={piece}
          colour={palette[piece.colour]}
          progress={progress}
          width={width}
          height={height}
        />
      ))}
    </View>
  );
}

function Piece({
  piece,
  colour,
  progress,
  width,
  height,
}: {
  piece: ConfettiPiece;
  colour: string;
  progress: SharedValue<number>;
  width: number;
  height: number;
}) {
  const style = useAnimatedStyle(() => {
    const t = interpolate(progress.value, [piece.delay, 1], [0, 1], 'clamp');
    return {
      opacity:
        progress.value >= 1 ? 0 : interpolate(t, [0, 0.75, 1], [1, 1, 0]),
      transform: [
        { translateX: (piece.x + piece.drift * t) * width },
        { translateY: -20 + piece.fall * height * t },
        { rotate: `${piece.spin * 360 * t}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.piece,
        piece.wide ? styles.strip : styles.square,
        { backgroundColor: colour },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', left: 0, top: 0, borderRadius: 1 },
  strip: { width: 10, height: 4 },
  square: { width: 6, height: 6 },
});
