// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A foil face: a diagonal gradient from `gradients.foil` with a soft sheen across it, drawn to fill
 * its box. The sealed pull card and the face-down posters wear it.
 */
import React, { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { gradients } from './theme';

export function Foil({
  width,
  height,
  rx,
  colours = gradients.foil,
}: {
  width: number;
  height: number;
  rx: number;
  colours?: readonly string[];
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`f${id}`} x1="0" y1="0" x2="1" y2="1">
          {colours.map((c, i) => (
            <Stop
              key={c + i}
              offset={colours.length === 1 ? 0 : i / (colours.length - 1)}
              stopColor={c}
            />
          ))}
        </LinearGradient>
        <LinearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="0.4">
          {gradients.reflection.map(r => (
            <Stop
              key={r.offset}
              offset={r.offset}
              stopColor={r.color}
              stopOpacity={r.opacity}
            />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} rx={rx} fill={`url(#f${id})`} />
      <Rect width={width} height={height} rx={rx} fill={`url(#s${id})`} />
    </Svg>
  );
}
