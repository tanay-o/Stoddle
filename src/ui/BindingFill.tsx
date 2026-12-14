// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { BindingName } from '../domain/bindings';
import { bindings } from './theme';

/**
 * A binding's cloth: light at the top left to dark at the bottom right, like light on a cover.
 * It fills its parent, which clips it. The only other gradient is a circle's glow behind a cover (CoverGlow).
 * The size comes from the absolute fill alone: a percentage width would be worked out
 * inside the parent's padding and leave the cloth short.
 */
export function BindingFill({ binding }: { binding: BindingName }) {
  const { light, dark } = bindings[binding];
  const id = `binding-${binding}`;
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} />
          <Stop offset="1" stopColor={dark} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
