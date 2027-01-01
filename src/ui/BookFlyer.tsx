// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The 3D book on its way between Shelf and the book view (1.2): it turns as it goes, from the flat
 * cover you tapped to where it rests, and back from however it was turned.
 */
import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import { drawOrder } from '../domain/book3d';
import type { BookTab } from '../domain/bookTabs';
import { bookFlight } from '../domain/coverFlight';
import type { Rect } from '../domain/coverFlight';
import { drawBook, tabMeshes } from './bookMesh';
import type { BookParts } from './bookMesh';

export function BookFlyer({
  parts,
  tabs,
  from,
  to,
  turn,
  progress,
  width,
  height,
}: {
  parts: BookParts;
  tabs: readonly BookTab[];
  /** Its cover on Shelf, and its place in the book view, on the screen. */
  from: Rect;
  to: Rect;
  /** How far it is turned in the book view, in degrees. */
  turn: number;
  /** 0 on Shelf, 1 in its place. */
  progress: SharedValue<number>;
  width: number;
  height: number;
}) {
  const stuck = useMemo(() => tabMeshes(tabs), [tabs]);
  const picture = useDerivedValue(() => {
    const { depth, wide } = parts.model;
    const pose = bookFlight(from, to, progress.value, turn, depth, wide);
    return createPicture(
      canvas => {
        'worklet';
        drawBook(canvas, parts, pose, 0, drawOrder(0), stuck);
      },
      { width, height },
    );
  }, [parts, stuck, from, to, turn, width, height]);
  return (
    <Canvas
      testID="book-flyer"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Picture picture={picture} />
    </Canvas>
  );
}
