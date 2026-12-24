// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Placing a photographed book's corners (1.2, F27; the user's design, 2026-12-24). The photo, a
 * handle outside each corner, and four small squares that show each corner close up. A handle moves
 * its corner with the finger, with a larger close-up while it does; in a small square the picture
 * moves under the cross, slowly. One canvas draws it all, on the UI thread.
 */
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BlendMode,
  Canvas,
  ClipOp,
  FilterMode,
  MipmapMode,
  PaintStyle,
  Picture,
  Skia,
  VertexMode,
  createPicture,
} from '@shopify/react-native-skia';
import type { SkCanvas, SkImage } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { moveCorner } from '../../domain/bookCorners';
import type { Quad } from '../../domain/bookCorners';
import {
  CLOSE_UP,
  HANDLE,
  cornerAt,
  cornerStage,
  dragCorner,
  grabAt,
  handlesOf,
} from '../../domain/cornerStage';
import type { Grab, Stage } from '../../domain/cornerStage';
import type { BookPhoto } from '../../ui/bookPhoto';
import { haptics } from '../../ui/haptics';
import { cornerPaints, radius, useColors } from '../../ui/theme';

const NAMES = [
  'Top left corner',
  'Top right corner',
  'Bottom right corner',
  'Bottom left corner',
];
/** One step for a screen reader, as a part of the photo. */
const STEP = 0.004;
const MOVES = [
  { name: 'left', label: 'Move Left', dx: -STEP, dy: 0 },
  { name: 'right', label: 'Move Right', dx: STEP, dy: 0 },
  { name: 'up', label: 'Move Up', dx: 0, dy: -STEP },
  { name: 'down', label: 'Move Down', dx: 0, dy: STEP },
];
/** The larger close-up while a handle is dragged. */
const LARGE = 124;
/** The ring in the middle of a close-up, left open so the exact spot shows. */
const RING = 7;

function usePaints() {
  const colors = useColors();
  return useMemo(() => {
    const paint = (colour: string, width?: number) => {
      const made = Skia.Paint();
      made.setAntiAlias(true);
      made.setColor(Skia.Color(colour));
      if (width !== undefined) {
        made.setStyle(PaintStyle.Stroke);
        made.setStrokeWidth(width);
      }
      return made;
    };
    return {
      behind: paint(colors.cameraBackdrop),
      dim: paint(cornerPaints.dim),
      line: paint(colors.onCamera, 1.6),
      under: paint(cornerPaints.under, 3.6),
      dot: paint(colors.onCamera),
      handle: paint(colors.onCamera),
      held: paint(cornerPaints.held),
      rim: paint(colors.cameraBackdrop, 1.5),
      edge: paint(colors.rule, 1.5),
      chosen: paint(colors.buckram, 3),
    };
  }, [colors]);
}
type Paints = ReturnType<typeof usePaints>;

/** One corner close up in a square: the picture, the two edges that meet, and the ring. */
function drawCloseUp(
  canvas: SkCanvas,
  image: SkImage,
  quad: Quad,
  corner: number,
  stage: Stage,
  box: { x: number; y: number; size: number },
  paints: Paints,
  chosen: boolean,
) {
  'worklet';
  const { photo } = stage;
  const spot = cornerAt(quad, corner, stage);
  const mid = { x: box.x + box.size / 2, y: box.y + box.size / 2 };
  const shape = Skia.RRectXY(
    Skia.XYWHRect(box.x, box.y, box.size, box.size),
    radius.md,
    radius.md,
  );
  canvas.save();
  canvas.clipRRect(shape, ClipOp.Intersect, true);
  canvas.drawRRect(shape, paints.behind);
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    Skia.XYWHRect(
      mid.x + (photo.x - spot.x) * CLOSE_UP,
      mid.y + (photo.y - spot.y) * CLOSE_UP,
      photo.width * CLOSE_UP,
      photo.height * CLOSE_UP,
    ),
    FilterMode.Linear,
    MipmapMode.None,
  );
  for (const paint of [paints.under, paints.line]) {
    for (const next of [(corner + 1) % 4, (corner + 3) % 4]) {
      const other = cornerAt(quad, next, stage);
      const [dx, dy] = [other.x - spot.x, other.y - spot.y];
      const far = Math.max(1, Math.hypot(dx, dy));
      canvas.drawLine(
        mid.x + (dx / far) * RING,
        mid.y + (dy / far) * RING,
        mid.x + (dx / far) * box.size,
        mid.y + (dy / far) * box.size,
        paint,
      );
    }
    canvas.drawCircle(mid.x, mid.y, RING, paint);
  }
  canvas.drawCircle(mid.x, mid.y, 1.2, paints.dot);
  canvas.restore();
  canvas.drawRRect(shape, chosen ? paints.chosen : paints.edge);
}

function drawStage(
  canvas: SkCanvas,
  image: SkImage,
  quad: Quad,
  stage: Stage,
  held: Grab | null,
  last: number,
  paints: Paints,
) {
  'worklet';
  const { photo } = stage;
  const frame = Skia.RRectXY(
    Skia.XYWHRect(photo.x, photo.y, photo.width, photo.height),
    radius.md,
    radius.md,
  );
  canvas.save();
  canvas.clipRRect(frame, ClipOp.Intersect, true);
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    Skia.XYWHRect(photo.x, photo.y, photo.width, photo.height),
    FilterMode.Linear,
    MipmapMode.None,
  );
  // Everything outside the book is dimmed: a ring of eight triangles round it.
  const corners = [0, 1, 2, 3].map(i => cornerAt(quad, i, stage));
  const [right, foot] = [photo.x + photo.width, photo.y + photo.height];
  canvas.drawVertices(
    Skia.MakeVertices(
      VertexMode.Triangles,
      [
        { x: photo.x, y: photo.y },
        { x: right, y: photo.y },
        { x: right, y: foot },
        { x: photo.x, y: foot },
        ...corners,
      ],
      undefined,
      undefined,
      [0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 6, 5, 2, 3, 6, 3, 7, 6, 3, 0, 7, 0, 4, 7],
    ),
    BlendMode.SrcOver,
    paints.dim,
  );
  canvas.restore();
  const handles = handlesOf(quad, stage);
  for (const paint of [paints.under, paints.line])
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % 4];
      canvas.drawLine(corner.x, corner.y, next.x, next.y, paint);
    });
  corners.forEach((corner, i) => {
    canvas.drawLine(
      corner.x,
      corner.y,
      handles[i].x,
      handles[i].y,
      paints.line,
    );
    canvas.drawCircle(corner.x, corner.y, 3, paints.dot);
    canvas.drawCircle(
      handles[i].x,
      handles[i].y,
      HANDLE.radius,
      i === last ? paints.held : paints.handle,
    );
    canvas.drawCircle(handles[i].x, handles[i].y, HANDLE.radius, paints.rim);
  });
  stage.squares.forEach((square, i) =>
    drawCloseUp(canvas, image, quad, i, stage, square, paints, i === last),
  );
  if (held && !held.square) {
    // On the other side from the corner held, so the finger isn't over it.
    const onLeft = corners[held.corner].x < stage.width / 2;
    drawCloseUp(
      canvas,
      image,
      quad,
      held.corner,
      stage,
      { x: onLeft ? stage.width - LARGE - 8 : 8, y: 8, size: LARGE },
      paints,
      false,
    );
  }
}

export function CornerStage({
  photo,
  quad,
  onMoved,
}: {
  photo: BookPhoto;
  /** The corners, moved here on the UI thread. */
  quad: SharedValue<Quad>;
  onMoved: () => void;
}) {
  const paints = usePaints();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const held = useSharedValue<Grab | null>(null);
  const last = useSharedValue(0);
  const { image } = photo;
  const stage = useMemo(
    () => cornerStage(room.width, room.height, photo.width, photo.height),
    [room, photo],
  );
  const ready = room.width > 0;

  const picture = useDerivedValue(
    () =>
      createPicture(
        canvas => {
          'worklet';
          if (ready)
            drawStage(
              canvas,
              image,
              quad.value,
              stage,
              held.value,
              last.value,
              paints,
            );
        },
        { width: Math.max(1, room.width), height: Math.max(1, room.height) },
      ),
    [stage, image, paints, ready, room],
  );

  const pan = Gesture.Pan()
    .minDistance(0)
    .maxPointers(1)
    .onBegin(event => {
      const grab = grabAt(event.x, event.y, quad.value, stage);
      held.value = grab;
      if (!grab) return;
      last.value = grab.corner;
      scheduleOnRN(haptics.choose);
    })
    .onChange(event => {
      if (!held.value) return;
      quad.value = dragCorner(
        quad.value,
        held.value,
        event.changeX,
        event.changeY,
        stage,
      );
    })
    .onFinalize(() => {
      if (held.value) scheduleOnRN(onMoved);
      held.value = null;
    });

  return (
    <GestureDetector gesture={pan}>
      <View
        testID="corner-stage"
        style={styles.stage}
        onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          setRoom({ width, height });
        }}
      >
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Picture picture={picture} />
        </Canvas>
        {ready
          ? stage.squares.map((square, i) => (
              <View
                key={NAMES[i]}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={NAMES[i]}
                accessibilityHint="Actions move it a little at a time"
                accessibilityActions={MOVES.map(({ name, label }) => ({
                  name,
                  label,
                }))}
                onAccessibilityAction={event => {
                  const move = MOVES.find(
                    m => m.name === event.nativeEvent.actionName,
                  );
                  if (!move) return;
                  last.value = i;
                  quad.value = moveCorner(quad.value, i, move.dx, move.dy);
                  onMoved();
                }}
                style={[
                  styles.square,
                  {
                    left: square.x,
                    top: square.y,
                    width: square.size,
                    height: square.size,
                  },
                ]}
              />
            ))
          : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1 },
  square: { position: 'absolute' },
});
