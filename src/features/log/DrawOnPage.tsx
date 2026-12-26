// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Drawing on a page of your copy (1.2, F24): the strokes on it, and the finger that adds one or rubs
 * some out. The stroke being drawn is painted on the UI thread, so it keeps up with the finger. A
 * second finger is left alone, and lifting the first ends the stroke.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Picture, createPicture } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { LEAF } from '../../domain/book3d';
import { STROKE_POINTS } from '../../domain/drawing';
import type { Ink, Stroke } from '../../domain/drawing';
import type { NoteShape } from '../../domain/stationery';
import {
  clipToNote,
  drawDrawing,
  drawStroke,
  inkPaint,
} from '../../ui/pageDrawing';

/** Null rubs out. */
export type Tool = Ink | null;

/** What is drawn, under what is stuck on. `live` is the stroke under the finger. */
export function Drawing({
  strokes,
  tool,
  live,
  scale,
  room = LEAF,
  note,
}: {
  strokes: readonly Stroke[];
  tool: Tool;
  live: SharedValue<number[]>;
  scale: number;
  /** How large what it is drawn on is, in its own points: the page, unless given. */
  room?: { width: number; height: number };
  /** The shape of the sticky note it is on, which nothing goes past. */
  note?: NoteShape;
}) {
  const [width, height] = [room.width * scale, room.height * scale];
  const done = useMemo(
    () =>
      createPicture(
        canvas => {
          canvas.scale(scale, scale);
          if (note) clipToNote(canvas, note);
          drawDrawing(canvas, strokes);
        },
        { width, height },
      ),
    [strokes, scale, width, height, note],
  );
  const paint = useMemo(() => (tool ? inkPaint(tool) : null), [tool]);
  const drawn = useDerivedValue(() => {
    const points = live.value;
    return createPicture(
      canvas => {
        'worklet';
        if (!paint || points.length < 2) return;
        canvas.scale(scale, scale);
        if (note) clipToNote(canvas, note);
        drawStroke(canvas, points, paint);
      },
      { width, height },
    );
  }, [paint, scale, width, height, note]);
  // The stroke just drawn stays under the finger until it is one of those on the page.
  useEffect(() => {
    live.value = [];
  }, [strokes, live]);
  return (
    <Canvas
      testID="drawing"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Picture picture={done} />
      <Picture picture={drawn} />
    </Canvas>
  );
}

/** Takes the finger over the whole page, or note, while the reader draws. */
export function DrawHere({
  label,
  live,
  scale,
  erasing,
  onDrawn,
}: {
  /** What it is, for a screen reader. */
  label: string;
  live: SharedValue<number[]>;
  scale: number;
  erasing: boolean;
  /** A stroke, or the eraser's way, in the page's points. */
  onDrawn: (points: number[]) => void;
}) {
  const tell = useRef(onDrawn);
  tell.current = onDrawn;
  const path = useSharedValue<number[]>([]);
  const gesture = useMemo(() => {
    const drawn = (points: number[]) => tell.current(points);
    const add = (x: number, y: number) => {
      'worklet';
      const next = [...path.value, x / scale, y / scale];
      path.value = next;
      if (!erasing) live.value = next;
      else if (next.length >= 2) {
        // The eraser takes a stroke as it reaches it.
        scheduleOnRN(drawn, next.slice(-4));
      }
    };
    return Gesture.Pan()
      .withTestId('draw')
      .minDistance(0)
      .maxPointers(1)
      .shouldCancelWhenOutside(false)
      .onBegin(event => {
        path.value = [];
        add(event.x, event.y);
      })
      .onUpdate(event => {
        const last = path.value.length - 2;
        if (
          last >= 0 &&
          Math.hypot(
            event.x / scale - path.value[last],
            event.y / scale - path.value[last + 1],
          ) < 0.6
        )
          return;
        add(event.x, event.y);
        if (!erasing && path.value.length >= STROKE_POINTS * 2) {
          scheduleOnRN(drawn, path.value);
          path.value = path.value.slice(-2);
        }
      })
      .onFinalize(() => {
        if (!erasing && path.value.length >= 2) scheduleOnRN(drawn, path.value);
        path.value = [];
      });
  }, [erasing, live, path, scale]);
  return (
    <GestureDetector gesture={gesture}>
      <View
        testID="draw-here"
        collapsable={false}
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityLabel={`${label}, to draw on`}
      />
    </GestureDetector>
  );
}
