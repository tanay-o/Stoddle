// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy as the book it is (1.2, F27): its front, spine, back and page edges, thicker with more
 * pages and more worn with its condition. It rests turned so the spine shows; a sideways drag turns
 * it and a tap opens it. The shape is `domain/book3d`, what covers it `bookSkin`, and every frame is
 * drawn on the UI thread. Until it is ready, or if it can't be drawn, the flat cover (`children`)
 * stands in its place.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BlendMode,
  Canvas,
  FilterMode,
  MipmapMode,
  Picture,
  Skia,
  TileMode,
  VertexMode,
  createPicture,
} from '@shopify/react-native-skia';
import type {
  SkCanvas,
  SkImage,
  SkPaint,
  SkPoint,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  BOOK,
  blockPoints,
  bookModel,
  coverPoints,
  drawOrder,
  facing,
  project,
  shade,
} from '../domain/book3d';
import type { BookModel, Grid } from '../domain/book3d';
import type { CopyCondition } from '../domain/bookCopy';
import { sizeOf } from './bookPhoto';
import { SKIN_SCALE, makeSkin } from './bookSkin';
import type { BookSkin } from './bookSkin';
import { motionTiming } from './motion';
import { book3dRoom } from './theme';

/** Degrees for each point dragged: across the cover is half a turn. */
const PER_POINT = 0.9;
/** A sideways drag is the book's before the carousel round it takes it; an upright one scrolls. */
const DRAG_FROM = 6;
const SCROLL_FROM = 12;
const WIDE = BOOK.width + book3dRoom.x * 2;
const TALL = BOOK.height + book3dRoom.y * 2;

const SIDES = [
  { name: 'spine', label: 'Turn to Spine', shown: 'Spine', turn: 70 },
  { name: 'back', label: 'Turn to Back', shown: 'Back', turn: 152 },
  { name: 'front', label: 'Turn to Front', shown: 'Front', turn: BOOK.rest },
];

/** One part of the book, ready to draw: its grid, its picture and where each point is on it. */
interface Mesh {
  grid: Grid;
  paint: SkPaint;
  places: SkPoint[];
}

function mesh(
  grid: Grid,
  image: SkImage,
  place: (column: number, row: number) => SkPoint,
): Mesh {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setShader(
    image.makeShaderOptions(
      TileMode.Clamp,
      TileMode.Clamp,
      FilterMode.Linear,
      MipmapMode.None,
    ),
  );
  const places: SkPoint[] = [];
  for (let i = 0; i <= grid.cols; i++)
    for (let j = 0; j <= grid.rows; j++) places.push(place(i, j / grid.rows));
  return { grid, paint, places };
}

/**
 * The book's parts with the shape they were made for. They are kept as one, because a photographed
 * spine changes how many points the pages have, and Skia refuses a picture made for another number.
 */
function meshes(model: BookModel, skin: BookSkin) {
  const { along, block, cover } = model;
  return {
    model,
    outside: mesh(cover, skin.strip, (i, v) => ({
      x: along[i] * SKIN_SCALE,
      y: v * BOOK.height * SKIN_SCALE,
    })),
    inside: mesh(cover, skin.inside, (i, v) => ({
      x: along[i],
      y: v * BOOK.height,
    })),
    pages: mesh(block, skin.edges, i => ({ x: (i / block.cols) * 256, y: 2 })),
  };
}

function drawMesh(
  canvas: SkCanvas,
  part: Mesh,
  flat: number[],
  index: number[],
  light: number[],
) {
  'worklet';
  if (index.length === 0) return;
  const points: SkPoint[] = [];
  const colours: Float32Array[] = [];
  for (let k = 0; k < light.length; k++) {
    points.push({ x: flat[k * 2], y: flat[k * 2 + 1] });
    colours.push(Float32Array.of(light[k], light[k], light[k], 1));
  }
  canvas.drawVertices(
    Skia.MakeVertices(
      VertexMode.Triangles,
      points,
      part.places,
      colours,
      index,
    ),
    BlendMode.Modulate,
    part.paint,
  );
}

export function Book3D({
  title,
  author,
  front,
  spine,
  back,
  pages,
  condition,
  seed,
  ready = true,
  onCover,
  hint,
  children,
}: {
  title: string;
  author: string;
  /** The copy's sides, `data:` URIs; a side with no photo is drawn. */
  front: string;
  spine: string | null;
  back: string | null;
  /** The book's page count, for how thick it is. */
  pages: number;
  condition: CopyCondition | null;
  /** The book's own, so its wear is always the same: its id. */
  seed: string;
  /** False while the cover flies into place, so nothing is painted under it. */
  ready?: boolean;
  onCover: () => void;
  hint?: string;
  /** The flat cover. */
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const model = useMemo(
    () => bookModel({ pages, spine: sizeOf(spine), condition, seed }),
    [pages, spine, condition, seed],
  );
  const [parts, setParts] = useState<ReturnType<typeof meshes> | null>(null);
  const turn = useSharedValue(0);
  const dragFrom = useSharedValue(0);
  const [shown, setShown] = useState('Front');

  useEffect(() => {
    if (!ready) return;
    try {
      const skin = makeSkin(model, { front, spine, back, title, author, seed });
      setParts(meshes(model, skin));
    } catch (error) {
      console.warn('[book3d]', error);
      setParts(null);
    }
  }, [ready, model, front, spine, back, title, author, seed]);

  // It lands flat, as the cover did, and turns to show its spine.
  const drawn = parts !== null;
  useEffect(() => {
    if (drawn)
      turn.value = withTiming(
        BOOK.rest,
        motionTiming('standard', 'inOut', reduceMotion),
      );
  }, [drawn, turn, reduceMotion]);

  const picture = useDerivedValue(() => {
    const pose = {
      turn: turn.value,
      tilt: (BOOK.tilt * Math.min(BOOK.rest, Math.abs(turn.value))) / BOOK.rest,
      scale: 1,
      x: WIDE / 2,
      y: TALL / 2,
    };
    return createPicture(
      canvas => {
        'worklet';
        if (!parts) return;
        const { model: shape } = parts;
        const cover = coverPoints(shape, 0);
        const coverFlat = project(cover, pose);
        const coverLight = shade(cover, shape.cover, pose);
        for (const layer of drawOrder(0)) {
          if (layer === 'pages') {
            const block = blockPoints(shape);
            const flat = project(block, pose);
            drawMesh(
              canvas,
              parts.pages,
              flat,
              facing(flat, shape.block, true),
              shade(block, shape.block, pose),
            );
          } else
            drawMesh(
              canvas,
              parts[layer],
              coverFlat,
              facing(coverFlat, shape.cover, layer === 'outside'),
              coverLight,
            );
        }
      },
      { width: WIDE, height: TALL },
    );
  }, [parts]);

  if (!drawn) return <>{children}</>;

  const turnTo = (name: string) => {
    const side = SIDES.find(s => s.name === name);
    if (!side) return;
    setShown(side.shown);
    turn.value = withTiming(
      side.turn,
      motionTiming('standard', 'inOut', reduceMotion),
    );
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-DRAG_FROM, DRAG_FROM])
    .failOffsetY([-SCROLL_FROM, SCROLL_FROM])
    .onStart(() => {
      cancelAnimation(turn);
      dragFrom.value = turn.value;
    })
    .onUpdate(event => {
      turn.value = dragFrom.value + event.translationX * PER_POINT;
    })
    .onEnd(event => {
      if (!reduceMotion)
        turn.value = withDecay({
          velocity: event.velocityX * PER_POINT,
          deceleration: 0.994,
        });
    });
  const tap = Gesture.Tap().onEnd(() => {
    scheduleOnRN(onCover);
  });

  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <View
        testID="book-3d"
        style={styles.place}
        accessible
        accessibilityRole="imagebutton"
        accessibilityLabel={`${title}, cover`}
        accessibilityHint={hint}
        accessibilityValue={{ text: shown }}
        accessibilityActions={SIDES.map(({ name, label }) => ({ name, label }))}
        onAccessibilityAction={event => turnTo(event.nativeEvent.actionName)}
        onAccessibilityTap={onCover}
      >
        <Canvas style={styles.canvas} pointerEvents="none">
          <Picture picture={picture} />
        </Canvas>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  place: { width: BOOK.width, height: BOOK.height },
  canvas: {
    position: 'absolute',
    left: -book3dRoom.x,
    top: -book3dRoom.y,
    width: WIDE,
    height: TALL,
  },
});
