// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The ring round someone's picture (F28): a part in its own colour for each kind of thing they
 * wait for, or a thin, quiet one with nothing waiting. A green dot says they are nearby. Colour is
 * never the only sign: whoever draws it says the same in words to a screen reader.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { WaitingKind } from '../domain/friendsBar';
import { useColors, waitingColours } from './theme';

/**
 * The ring's width from edge to edge, in whole points: the phone cuts a drawing's canvas down to
 * them, and the ring's right and bottom with it.
 */
export const ringSize = (picture: number) => 2 * Math.round(picture * 0.57);

/** Empty canvas round the ring, so its soft edge is never cut flat. */
const BLEED = 4;
/** How far the ring reaches in under the picture's edge, so the two touch. */
const UNDER = 0.4;

/** The coloured parts alone, inside an `Svg`: one for each kind, with a gap between them. */
function RingParts({
  middle,
  r,
  line,
  kinds,
}: {
  middle: number;
  r: number;
  line: number;
  kinds: readonly WaitingKind[];
}) {
  const round = 2 * Math.PI * r;
  const part = round / Math.max(1, kinds.length);
  // The round ends reach half a line into the gap on each side.
  const gap = kinds.length > 1 ? round * 0.045 + line : 0;
  return (
    <>
      {kinds.map((kind, i) => (
        <Circle
          // Made anew when the parts change: the drawing keeps an old gap otherwise.
          key={`${kind}-${kinds.length}`}
          cx={middle}
          cy={middle}
          r={r}
          fill="none"
          stroke={waitingColours[kind]}
          strokeWidth={line}
          strokeLinecap={gap > 0 ? 'round' : 'butt'}
          strokeDasharray={
            gap > 0 ? [part - gap, round - part + gap] : undefined
          }
          strokeDashoffset={gap > 0 ? -(i * part + gap / 2) : undefined}
          transform={`rotate(-90 ${middle} ${middle})`}
        />
      ))}
    </>
  );
}

export function WaitingRing({
  picture,
  kinds,
  nearby,
  children,
}: {
  /** The picture's size; the ring stands outside it. */
  picture: number;
  kinds: readonly WaitingKind[];
  nearby: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  const size = ringSize(picture);
  const middle = size / 2;
  const line = middle - picture / 2 + UNDER;
  const r = middle - line / 2;
  const dot = size * 0.125;
  const dotAt = middle + middle * 0.7;
  return (
    <View
      style={[styles.box, { width: size, height: size }]}
      testID={`ring-${kinds.join('-') || 'quiet'}`}
    >
      {children}
      <Svg
        testID="ring-canvas"
        width={size + 2 * BLEED}
        height={size + 2 * BLEED}
        viewBox={`${-BLEED} ${-BLEED} ${size + 2 * BLEED} ${size + 2 * BLEED}`}
        style={styles.canvas}
        pointerEvents="none"
      >
        {kinds.length === 0 ? (
          <Circle
            cx={middle}
            cy={middle}
            r={middle - 0.6}
            fill="none"
            stroke={colors.rule}
            strokeWidth={1.2}
          />
        ) : (
          <RingParts middle={middle} r={r} line={line} kinds={kinds} />
        )}
        {nearby ? (
          <Circle
            testID="nearby-dot"
            cx={dotAt}
            cy={dotAt}
            r={dot}
            fill={waitingColours.nearby}
            stroke={colors.paper}
            strokeWidth={size * 0.04}
          />
        ) : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // The dot stands a little outside the ring.
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  canvas: { position: 'absolute', left: -BLEED, top: -BLEED },
});
