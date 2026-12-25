// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The parts of a 3D book, ready to draw, and the drawing of them (1.2, F27): for the closed book
 * (`Book3D`) and the opened one (`features/log/InsideCopy`). What draws runs on the UI thread.
 */
import {
  BlendMode,
  ClipOp,
  FilterMode,
  MipmapMode,
  Skia,
  TileMode,
  VertexMode,
} from '@shopify/react-native-skia';
import type {
  SkCanvas,
  SkImage,
  SkPaint,
  SkPath,
  SkPoint,
} from '@shopify/react-native-skia';

import {
  BOOK,
  LEAF,
  blockPoints,
  coverLayer,
  coverPoints,
  facePoints,
  facing,
  leafPoints,
  onlySeen,
  project,
  restack,
  shade,
} from '../domain/book3d';
import type { BookLayer, BookModel, BookPose, Grid } from '../domain/book3d';
import { edgeShows, noteCut, notePlace, tabPoints } from '../domain/bookTabs';
import type { BookTab } from '../domain/bookTabs';
import { NOTE_SHAPES, stationeryColour } from '../domain/stationery';
import { STUCK_SIZE } from '../domain/stuck';
import { SKIN_SCALE } from './bookSkin';
import type { BookSkin } from './bookSkin';

/** One part of the book: its grid, its picture and where each point is on it. */
export interface Mesh {
  grid: Grid;
  paint: SkPaint;
  places: SkPoint[];
  /** How far a loose page's picture goes past its paper. */
  past: number;
}

function mesh(
  grid: Grid,
  image: SkImage,
  place: (column: number, row: number) => SkPoint,
  past = 0,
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
  return { grid, paint, places, past };
}

/**
 * The book's parts with the shape they were made for. They are kept as one, because a photographed
 * spine changes how many points the pages have, and Skia refuses a picture made for another number.
 */
export function bookParts(model: BookModel, skin: BookSkin) {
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
    /** The first and last page of the block. */
    face: mesh(model.face, skin.page, (i, v) => ({
      x: (i / model.face.cols) * LEAF.width,
      y: v * LEAF.height,
    })),
  };
}
export type BookParts = ReturnType<typeof bookParts>;

/**
 * One side of a loose page, from its picture painted at `scale` pixels to a point. The picture goes
 * `past` points beyond the paper at the top, the right and the bottom.
 */
export function leafMesh(
  { leaf }: BookModel,
  image: SkImage,
  scale: number,
  past = 0,
): Mesh {
  return mesh(
    leaf,
    image,
    (i, v) => ({
      x: (i / leaf.cols) * (LEAF.width + past) * scale,
      y: v * (LEAF.height + past * 2) * scale,
    }),
    past,
  );
}

/** How many shades of light there are: finer than a screen shows. */
const SHADES = 512;

/** A shade as Skia takes it. Made once each on the UI thread: a new one for every point is slow. */
function shadeColour(light: number): Float32Array {
  'worklet';
  const kept = globalThis as { stoddleShades?: Float32Array[] };
  const shades = (kept.stoddleShades ??= []);
  const k = Math.round(light * SHADES);
  return (shades[k] ??= Float32Array.of(k / SHADES, k / SHADES, k / SHADES, 1));
}

/** Draws the triangles of `index`; `light` has their points in the order `onlySeen` gives. */
function drawMesh(
  canvas: SkCanvas,
  part: Mesh,
  flat: number[],
  { used, index }: { used: number[]; index: number[] },
  light: number[],
) {
  'worklet';
  const points: SkPoint[] = [];
  const places: SkPoint[] = [];
  const colours: Float32Array[] = [];
  for (let n = 0; n < used.length; n++) {
    const k = used[n];
    points.push({ x: flat[k * 2], y: flat[k * 2 + 1] });
    places.push(part.places[k]);
    colours.push(shadeColour(light[n]));
  }
  canvas.drawVertices(
    Skia.MakeVertices(VertexMode.Triangles, points, places, colours, index),
    BlendMode.Modulate,
    part.paint,
  );
}

/** A tab, a strip or a note that sticks out of the closed book, ready to draw. */
export interface TabMesh {
  tab: BookTab;
  paint: SkPaint;
  /** A note's outline, one wide and one tall. */
  outline: SkPath | null;
}

export function tabMeshes(tabs: readonly BookTab[]): TabMesh[] {
  return tabs.map(tab => {
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setColor(Skia.Color(stationeryColour(tab.item.colour).hex));
    const outline =
      tab.item.kind === 'note'
        ? Skia.Path.MakeFromSVGString(NOTE_SHAPES[tab.item.shape].path)
        : null;
    return { tab, paint, outline };
  });
}
const NO_TABS: readonly TabMesh[] = [];

/** How much of a tab's end its round corners take, and how dark it is where it leaves the pages. */
const ROUND = { tab: 0.34, strip: 0.1 } as const;
const AT_EDGE = 0.8;

function drawTab(
  canvas: SkCanvas,
  { tab, paint, outline }: TabMesh,
  model: BookModel,
  block: number[],
  pose: BookPose,
) {
  'worklet';
  // The corners: where it leaves the pages and its end, first at one side, then at the other.
  const f = project(tabPoints(model, block, tab), pose);
  const { kind } = tab.item;
  if (kind === 'note') {
    if (!outline) return;
    const cut = noteCut(tab);
    canvas.save();
    canvas.concat(Skia.Matrix(notePlace(tab, f)));
    canvas.clipRect(
      Skia.XYWHRect(cut.x, cut.y, cut.width, cut.height),
      ClipOp.Intersect,
      true,
    );
    canvas.scale(STUCK_SIZE.note.width, STUCK_SIZE.note.height);
    canvas.drawPath(outline, paint);
    canvas.restore();
    return;
  }
  const at = (a: number, b: number, part: number): SkPoint => ({
    x: f[a * 2] + (f[b * 2] - f[a * 2]) * part,
    y: f[a * 2 + 1] + (f[b * 2 + 1] - f[a * 2 + 1]) * part,
  });
  const round = ROUND[kind];
  const along = Math.min(0.5, (round * tab.out) / tab.long);
  const points = [
    at(0, 0, 0),
    at(0, 1, 1 - round),
    at(0, 1, 1 - round * 0.3),
    at(1, 3, along * 0.3),
    at(1, 3, along),
    at(1, 3, 1 - along),
    at(1, 3, 1 - along * 0.3),
    at(2, 3, 1 - round * 0.3),
    at(2, 3, 1 - round),
    at(2, 2, 0),
  ];
  const colours: Float32Array[] = [];
  const index: number[] = [];
  for (let k = 0; k < points.length; k++) {
    const light = k === 0 || k === points.length - 1 ? AT_EDGE : 1;
    colours.push(Float32Array.of(light, light, light, 1));
    if (k > 1) index.push(0, k - 1, k);
  }
  canvas.drawVertices(
    Skia.MakeVertices(VertexMode.Triangles, points, undefined, colours, index),
    BlendMode.Modulate,
    paint,
  );
}

/** Where the card strip is, in space and on the canvas. */
export interface CoverNow {
  points: number[];
  flat: number[];
}

/** Works it out once, for a book drawn in more than one picture. */
export function coverNow(
  model: BookModel,
  pose: BookPose,
  open: number,
): CoverNow {
  'worklet';
  const points = coverPoints(model, open);
  return { points, flat: project(points, pose) };
}

/** Draws the book's own parts, back to front, with its front opened by `open` degrees. */
export function drawBook(
  canvas: SkCanvas,
  parts: BookParts,
  pose: BookPose,
  open: number,
  layers: readonly BookLayer[],
  tabs: readonly TabMesh[] = NO_TABS,
  card: CoverNow = coverNow(parts.model, pose, open),
) {
  'worklet';
  const { model } = parts;
  const { points: cover, flat: coverFlat } = card;
  for (const layer of layers) {
    if (layer === 'pages') {
      const block = blockPoints(model, open);
      // Those on an edge that faces away stick out from behind the book.
      for (const one of tabs)
        if (!edgeShows(one.tab.side, pose))
          drawTab(canvas, one, model, block, pose);
      for (const front of [true, false]) {
        const face = facePoints(model, front, open, block);
        const faceFlat = project(face, pose);
        const facingYou = onlySeen(facing(faceFlat, model.face, front));
        if (facingYou.used.length > 0)
          drawMesh(
            canvas,
            parts.face,
            faceFlat,
            facingYou,
            shade(face, model.face, pose, front, facingYou.used),
          );
      }
      const flat = project(block, pose);
      const seen = onlySeen(facing(flat, model.block, true));
      if (seen.used.length > 0)
        drawMesh(
          canvas,
          parts.pages,
          flat,
          seen,
          shade(block, model.block, pose, true, seen.used),
        );
      for (const one of tabs)
        if (edgeShows(one.tab.side, pose))
          drawTab(canvas, one, model, block, pose);
    } else {
      const { outer, from, to } = coverLayer(model, layer);
      const seen = onlySeen(facing(coverFlat, model.cover, outer, from, to));
      if (seen.used.length > 0)
        drawMesh(
          canvas,
          outer ? parts.outside : parts.inside,
          coverFlat,
          seen,
          shade(cover, model.cover, pose, outer, seen.used),
        );
    }
  }
}

/** A loose page: its two sides, which go equally far past the paper. */
export interface Leaf {
  front: Mesh;
  back: Mesh;
  /** How many pages down it lies, and how far it is turned, in degrees. */
  slot: number;
  turn: number;
}

interface LeafLight {
  outer: number[] | null;
  inner: number[] | null;
}

/**
 * Draws loose pages in the order given. Those turned as far as the one before them are the same
 * sheet, higher or lower, and lit the same, so that is worked out once.
 */
export function drawLeaves(
  canvas: SkCanvas,
  model: BookModel,
  leaves: readonly Leaf[],
  open: number,
  pose: BookPose,
) {
  'worklet';
  let last: {
    turn: number;
    past: number;
    slot: number;
    points: number[];
    light: LeafLight;
  } | null = null;
  for (const { front, back, slot, turn } of leaves) {
    const same = last && last.turn === turn && last.past === front.past;
    const points: number[] =
      last && same
        ? restack(last.points, model, last.slot, slot, turn)
        : leafPoints(model, slot, turn, open, front.past);
    const light: LeafLight =
      last && same ? last.light : { outer: null, inner: null };
    last = { turn, past: front.past, slot, points, light };
    const flat = project(points, pose);
    for (const outer of [true, false]) {
      const seen = facing(flat, model.leaf, outer);
      if (seen.length === 0) continue;
      const side = outer ? 'outer' : 'inner';
      const lit = light[side] ?? shade(points, model.leaf, pose, outer);
      light[side] = lit;
      const only = onlySeen(seen);
      drawMesh(
        canvas,
        outer ? front : back,
        flat,
        only,
        only.used.map(k => lit[k]),
      );
    }
  }
}
