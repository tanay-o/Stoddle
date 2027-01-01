// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The shape of your copy in 3D (1.2, F27): a paperback made of bent card and uneven paper. One
 * strip of card is the back, spine and front; a block of page layers that don't line up sits in it;
 * loose pages turn at the hinge. No edge is straight, and the more worn the copy, the less so.
 *
 * Lengths are points of a cover 180 × 264, from the middle of the book: x to the right, y down, z
 * toward the reader. Points are flat lists (x, y, z, x, …), column by column, to be quick to make.
 * What runs for every frame is a worklet; `bookModel` runs once and works out every bend first.
 */
import { NO_SHAPE } from './editionFacts';
import type { BookShape } from './editionFacts';
import type { CopyCondition } from './bookCopy';

export const BOOK = {
  width: 180,
  height: 264,
  /** How far it rests turned, in degrees, so its spine shows, and how far it tips toward you. */
  rest: 28,
  tilt: 6,
  /** How far the front opens, and a page turns. */
  open: 176,
  turned: 174,
  /** The eye's distance. */
  eye: 900,
} as const;

const RAD = Math.PI / 180;
/** How much smaller the page block is than its cover. */
const FORE = 4;
const TRIM = 6;
/** A loose page. */
export const LEAF = {
  width: BOOK.width - FORE,
  height: BOOK.height - TRIM,
} as const;

/** A sheet of `cols` × `rows` cells; its points run down each column in turn. */
export interface Grid {
  cols: number;
  rows: number;
}

export interface BookPose {
  /** Degrees about the upright, and tipped toward you. */
  turn: number;
  tilt: number;
  scale: number;
  /** Where its middle is on the canvas. */
  x: number;
  y: number;
  /** How wide it is drawn for the usual shape (2026-12-30): `BookModel.wide` closed, 1 left out or open. */
  wide?: number;
}

export interface BookModel {
  /** How thick it is, and how worn: 0 to 1. */
  depth: number;
  wear: number;
  /**
   * How wide the printed book is next to the usual shape, 1 when its size isn't known (2026-12-30).
   * Its points keep the usual width and are narrowed as they are drawn (`BookPose.wide`), so what
   * is on its pages stays true: they open at the usual width.
   */
  wide: number;
  cover: Grid;
  /** The cover's columns between which the spine is. */
  spineFrom: number;
  spineTo: number;
  /** Where each cover column is along the strip, from the back's free edge. */
  along: number[];
  block: Grid;
  /** The first and the last page of the block, as sheets: without them it would be hollow. */
  face: Grid;
  leaf: Grid;
  /** Where the page edges are in a flat book, worked out once. */
  blockAt: number[];
  /** How far each of those points goes with the bend of the front cover, and of the back. */
  blockUp: number[];
  blockDown: number[];
  /** How far each cover column's top and bottom edge strays, and each row's bend. */
  edge: number[];
  backBend: number[];
  spineBend: number[];
  frontBend: number[];
  leafBend: number[];
}

/** A page is 0.05 mm of a book 180 mm tall; between 6 and 70 mm. No page count counts as 300. */
export function bookThickness(pages: number): number {
  const mm = Math.max(6, Math.min(70, (pages > 0 ? pages : 300) * 0.05));
  return (mm / 180) * BOOK.height;
}

/** As thick as its photographed spine is wide for its height, or by the page count without one. */
export function spineThickness(
  photoWidth: number,
  photoHeight: number,
  pages: number,
): number {
  if (photoWidth <= 0 || photoHeight <= 0) return bookThickness(pages);
  return Math.max(
    bookThickness(1),
    Math.min(bookThickness(9000), (photoWidth / photoHeight) * BOOK.height),
  );
}

const WEAR: Record<CopyCondition, number> = {
  mint: 0.01,
  new: 0.05,
  good: 0.5,
  worn: 0.75,
  read: 1,
};

/** How worn a copy looks; one whose condition isn't set looks lightly used. */
export function wearOf(condition: CopyCondition | null): number {
  return condition === null ? 0.3 : WEAR[condition];
}

/** Numbers from 0 to 1, the same ones for the same seed (mulberry32). */
export function seeded(seed: string): () => number {
  let s = 0;
  for (let i = 0; i < seed.length; i++)
    // eslint-disable-next-line no-bitwise
    s = (Math.imul(s, 31) + seed.charCodeAt(i)) | 0;
  return () => {
    /* eslint-disable no-bitwise */
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    /* eslint-enable no-bitwise */
  };
}

/** A slow, uneven wave between -1 and 1, turning about every `step` points. */
export function unevenWave(
  random: () => number,
  step: number,
): (x: number) => number {
  const knots = Array.from({ length: 64 }, () => random() * 2 - 1);
  return x => {
    const p = Math.abs(x) / step;
    const i = Math.floor(p);
    const f = p - i;
    const k = f * f * (3 - 2 * f);
    return knots[i % 64] * (1 - k) + knots[(i + 1) % 64] * k;
  };
}

const smooth = (x: number) => {
  'worklet';
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** How far the front's free edge lifts, `s` of the way from its hinge and `v` from top (-1) to foot (1). */
const frontLift = (s: number, v: number, bend: number) => {
  'worklet';
  return (
    4.2 * s ** 3 +
    10 * smooth((s - 0.74) / 0.26) * smooth((v - 0.5) / 0.5) +
    3 * smooth((s - 0.86) / 0.14) * smooth((-v - 0.75) / 0.25) +
    0.9 * bend * s
  );
};

/** The same for the back, which bends the other way. */
const backLift = (s: number, v: number, bend: number) => {
  'worklet';
  return (
    3.2 * s ** 3 +
    5 * smooth((s - 0.72) / 0.28) * smooth((v - 0.55) / 0.45) +
    0.8 * bend * s
  );
};

/** How much of a cover's bend the page beside it takes. */
const FOLLOW = 0.9;

/** The value at `v` (-1 to 1) of evenly spread ones. */
function between(values: number[], v: number): number {
  'worklet';
  const p = Math.max(0, Math.min(1, (v + 1) / 2)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(p));
  return values[i] + (values[i + 1] - values[i]) * (p - i);
}

export function bookModel({
  pages,
  spine = null,
  shape = NO_SHAPE,
  condition,
  seed,
}: {
  pages: number;
  /** The size of the spine's photo, which says how thick the book really is. */
  spine?: { width: number; height: number } | null;
  /** The printed size, for its width, and its thickness while no spine is photographed. */
  shape?: BookShape;
  condition: CopyCondition | null;
  /** The book's own: two books bend differently, one always the same. */
  seed: string;
}): BookModel {
  const { width, height } = BOOK;
  const depth = spine
    ? spineThickness(spine.width, spine.height, pages)
    : spineThickness(shape.thick, 1, pages);
  const wide = shape.wide > 0 ? (shape.wide * height) / width : 1;
  const wear = wearOf(condition);
  const random = seeded(seed);
  const cover = { cols: 30, rows: 10 };
  const spineFrom = 10;
  const spineTo = 16;
  const along = Array.from({ length: cover.cols + 1 }, (_, i) =>
    i <= spineFrom
      ? (i / spineFrom) * width
      : i <= spineTo
      ? width + ((i - spineFrom) / (spineTo - spineFrom)) * depth
      : width + depth + ((i - spineTo) / (cover.cols - spineTo)) * width,
  );
  const edgeWave = unevenWave(random, 40);
  const rowWave = unevenWave(random, 30);
  const leafWave = unevenWave(random, 60);
  const rowAt = (rows: number, from: number) =>
    Array.from({ length: rows + 1 }, (_, j) => (j / rows) * height + from);
  const leaf = { cols: 14, rows: 8 };
  const face = { cols: 8, rows: 12 };
  const block = {
    cols: Math.max(8, Math.min(28, Math.round(depth * 0.6))),
    // Along the bottom, up the fore edge, back along the top, with a point at each corner.
    rows: face.cols * 2 + face.rows,
  };
  const blockAt = layPages(block, face, depth, wear, random);
  const bends = {
    edge: along.map(edgeWave),
    backBend: rowAt(cover.rows, 400).map(rowWave),
    spineBend: rowAt(cover.rows, 800).map(rowWave),
    frontBend: rowAt(cover.rows, 1200).map(rowWave),
    leafBend: rowAt(leaf.rows, 0).map(leafWave),
  };
  const blockUp: number[] = [];
  const blockDown: number[] = [];
  for (let k = 0; k < blockAt.length; k += 3) {
    const s = (blockAt[k] + width / 2) / width;
    const v = (blockAt[k + 1] * 2) / height;
    const u = Math.floor(k / 3 / (block.rows + 1)) / block.cols;
    // The outer pages bend with their cover, the middle ones hardly.
    blockUp.push(
      FOLLOW *
        wear *
        Math.max(0, u * 2 - 1) ** 2 *
        frontLift(s, v, between(bends.frontBend, v)),
    );
    blockDown.push(
      FOLLOW *
        wear *
        Math.max(0, 1 - u * 2) ** 2 *
        backLift(s, v, between(bends.backBend, v)),
    );
  }
  return {
    depth,
    wear,
    wide,
    cover,
    spineFrom,
    spineTo,
    along,
    block,
    face,
    leaf,
    blockAt,
    blockUp,
    blockDown,
    ...bends,
  };
}

/** The page edges: every layer is cut a little differently, and runs bottom, fore edge, top. */
function layPages(
  { cols, rows }: Grid,
  face: Grid,
  depth: number,
  wear: number,
  random: () => number,
): number[] {
  const loose = 0.25 + 0.75 * wear;
  const layers = Array.from({ length: cols + 1 }, () => ({
    fore: (random() - 0.5) * 1.7 * loose,
    top: (random() - 0.5) * 1.5 * loose,
    foot: (random() - 0.5) * 1.5 * loose,
  }));
  // A few pages stick out further than the rest.
  for (let i = 0; i < 2 + 3 * wear; i++) {
    const layer = layers[Math.floor(random() * cols)];
    layer.fore += 1.3 * loose;
    layer.top += 0.8 * loose;
  }
  const along = unevenWave(random, 30);
  const down = unevenWave(random, 24);
  const wide = BOOK.width - FORE;
  const tall = BOOK.height - TRIM;
  const left = -BOOK.width / 2;
  const points: number[] = [];
  for (let i = 0; i <= cols; i++) {
    const u = i / cols;
    const { fore, top, foot } = layers[i];
    const z = -depth / 2 + 0.8 + u * (depth - 1.6);
    // The block hollows a little at its fore edge.
    const right = left + wide + fore - 1.6 * Math.sin(u * Math.PI);
    const low = tall / 2 + foot;
    const high = -tall / 2 - top;
    for (let j = 0; j <= rows; j++) {
      const up = Math.max(0, Math.min(1, (j - face.cols) / face.rows));
      const across = Math.min(j, rows - j, face.cols) / face.cols;
      const y = low + (high - low) * up;
      if (across < 1)
        points.push(
          left + across * (right - left),
          y + wear * along(up * (wide + tall) + across * wide) * 0.7,
          z,
        );
      else points.push(right + wear * down(up * tall) * 0.9, y, z);
    }
  }
  return points;
}

/** The page edges with the front opened by `open` degrees: the bend goes as the front lies flat. */
export function blockPoints(model: BookModel, open: number): number[] {
  'worklet';
  const { blockAt, blockUp, blockDown } = model;
  const lying = Math.cos((open * RAD) / 2) ** 2;
  const points: number[] = [];
  for (let k = 0; k < blockUp.length; k++)
    points.push(
      blockAt[k * 3],
      blockAt[k * 3 + 1],
      blockAt[k * 3 + 2] + blockUp[k] * lying - blockDown[k],
    );
  return points;
}

/**
 * The top page of the block (`front`) or its last, down each column from the hinge. Its three free
 * sides are the points of the page edges, so the two always meet.
 */
export function facePoints(
  model: BookModel,
  front: boolean,
  open: number,
  /** The page edges, where the caller has worked them out already. */
  edges: number[] = blockPoints(model, open),
): number[] {
  'worklet';
  const { face, block, wear, frontBend, backBend } = model;
  const lying = Math.cos((open * RAD) / 2) ** 2;
  const layer = front ? block.cols * (block.rows + 1) : 0;
  const flatZ = model.blockAt[layer * 3 + 2];
  const points: number[] = [];
  for (let c = 0; c <= face.cols; c++) {
    const foot = (layer + c) * 3;
    const top = (layer + block.rows - c) * 3;
    for (let r = 0; r <= face.rows; r++) {
      const edge =
        r === face.rows
          ? foot
          : r === 0
          ? top
          : c === face.cols
          ? (layer + face.cols + face.rows - r) * 3
          : -1;
      if (edge >= 0) {
        points.push(edges[edge], edges[edge + 1], edges[edge + 2]);
        continue;
      }
      const down = r / face.rows;
      const x = edges[top] + (edges[foot] - edges[top]) * down;
      const y = edges[top + 1] + (edges[foot + 1] - edges[top + 1]) * down;
      const s = (x + BOOK.width / 2) / BOOK.width;
      const v = (y * 2) / BOOK.height;
      const bend = FOLLOW * wear;
      points.push(
        x,
        y,
        front
          ? flatZ + bend * lying * frontLift(s, v, between(frontBend, v))
          : flatZ - bend * backLift(s, v, between(backBend, v)),
      );
    }
  }
  return points;
}

/**
 * Where a sheet of width `wide` is, `s` along from its hinge, when turned by `angle`: its free end
 * trails by `lag`, and it rises out of the gutter by `gutter`. Gives x, z and its own angle there.
 */
function hang(
  s: number,
  wide: number,
  angle: number,
  lag: number,
  gutter: number,
): [number, number, number] {
  'worklet';
  const steps = 8;
  const ds = s / steps;
  let x = 0;
  let z = 0;
  let q = angle;
  for (let i = 0; i < steps; i++) {
    const u = ((i + 0.5) * ds) / wide;
    q =
      angle -
      lag * Math.sin(angle) * u * u * 1.4 +
      gutter * Math.exp(-u * 7) * Math.cos(angle);
    x += Math.cos(q) * ds;
    z += Math.sin(q) * ds;
  }
  return [x, z, q];
}

/** The card strip, with its front opened by `open` degrees. */
export function coverPoints(model: BookModel, open: number): number[] {
  'worklet';
  const { depth, wear, cover, along, edge } = model;
  const { width, height } = BOOK;
  const angle = open * RAD;
  // A bend in the front flattens out as it opens.
  const lying = wear * Math.cos(angle / 2) ** 2;
  const lean = 0.05 * wear * depth;
  const points: number[] = [];
  for (let i = 0; i <= cover.cols; i++) {
    const t = along[i];
    const onFront = t > width + depth;
    const s = onFront ? (t - width - depth) / width : (width - t) / width;
    const [x, z, q] = onFront
      ? hang(s * width, width, angle, 0.35, 0)
      : [0, 0, 0];
    for (let j = 0; j <= cover.rows; j++) {
      const v = (j / cover.rows) * 2 - 1;
      // The top and bottom edges stray, most at the very edge.
      const y =
        (v * height) / 2 +
        Math.sign(v) * wear * 0.9 * edge[i] * smooth((Math.abs(v) - 0.7) / 0.3);
      if (onFront) {
        // The free edge lifts, and its lower corner more.
        const up = lying * frontLift(s, v, model.frontBend[j]);
        points.push(
          -width / 2 + x - Math.sin(q) * up,
          y,
          depth / 2 + z + Math.cos(q) * up,
        );
      } else if (t <= width)
        points.push(
          -width / 2 + s * width,
          y,
          -depth / 2 - wear * backLift(s, v, model.backBend[j]),
        );
      else {
        const p = (t - width) / depth;
        const round = Math.sin(p * Math.PI);
        points.push(
          -width / 2 -
            (1.2 + 2.2 * wear) * round -
            lean * Math.sin(p * Math.PI * 2) * 0.5 +
            wear * 0.7 * model.spineBend[j] * round,
          y,
          -depth / 2 + p * depth,
        );
      }
    }
  }
  return points;
}

/** How high loose page `i` lies when turned by `turn`: all that tells it from another at that turn. */
function leafBase(model: BookModel, i: number, turn: number): number {
  'worklet';
  const right = Math.cos((turn * RAD) / 2) ** 2;
  // Under the pages above it on the right; over them once turned.
  return model.depth / 2 - 0.7 - i * 0.5 * right + (2 + i * 0.6) * (1 - right);
}

/** Page `from`'s points as page `to`'s, at the same turn: the same sheet, higher or lower. */
export function restack(
  points: number[],
  model: BookModel,
  from: number,
  to: number,
  turn: number,
): number[] {
  'worklet';
  const by = leafBase(model, to, turn) - leafBase(model, from, turn);
  const moved: number[] = [];
  for (let k = 0; k < points.length; k += 3)
    moved.push(points[k], points[k + 1], points[k + 2] + by);
  return moved;
}

/**
 * Loose page `i` (0 is on top), turned by `turn` degrees in a book whose front is `open`. `past` is how
 * far its sheet goes beyond the paper on the three free sides, for what sticks out of the page.
 */
export function leafPoints(
  model: BookModel,
  i: number,
  turn: number,
  open: number,
  past = 0,
): number[] {
  'worklet';
  const { leaf, leafBend } = model;
  const wide = BOOK.width - FORE;
  const tall = BOOK.height - TRIM;
  const angle = turn * RAD;
  const opened = Math.sin((open * RAD) / 2) ** 2;
  const base = leafBase(model, i, turn);
  const points: number[] = [];
  for (let c = 0; c <= leaf.cols; c++) {
    const u = (c / leaf.cols) * (1 + past / wide);
    const [x, z, q] = hang(u * wide, wide, angle, 1.05, 0.3 * opened);
    for (let j = 0; j <= leaf.rows; j++) {
      const up = 0.7 * opened * leafBend[j] * u;
      points.push(
        -BOOK.width / 2 + 0.6 + x - Math.sin(q) * up,
        (j / leaf.rows - 0.5) * (tall + past * 2),
        base + z + Math.cos(q) * up,
      );
    }
  }
  return points;
}

/** The points on the canvas, as x, y, x, y, …, seen from `BOOK.eye` away. */
export function project(points: number[], pose: BookPose): number[] {
  'worklet';
  const ca = Math.cos(pose.turn * RAD);
  const sa = Math.sin(pose.turn * RAD);
  const ct = Math.cos(pose.tilt * RAD);
  const st = Math.sin(pose.tilt * RAD);
  const wide = pose.wide ?? 1;
  const flat: number[] = [];
  for (let k = 0; k < points.length; k += 3) {
    const across = points[k] * wide;
    const x = across * ca + points[k + 2] * sa;
    const back = points[k + 2] * ca - across * sa;
    const y = points[k + 1] * ct + back * st;
    const z = back * ct - points[k + 1] * st;
    const near = (pose.scale * BOOK.eye) / (BOOK.eye - z * pose.scale);
    flat.push(pose.x + x * near, pose.y + y * near);
  }
  return flat;
}

// Worklets hold on to what they call when they are made, so helpers come before their callers.

/** Which side of the line from point `a` to point `b` a place is on. */
const cross = (flat: number[], a: number, b: number, x: number, y: number) => {
  'worklet';
  const ax = flat[a * 2];
  const ay = flat[a * 2 + 1];
  return (flat[b * 2] - ax) * (y - ay) - (flat[b * 2 + 1] - ay) * (x - ax);
};

const faces = (flat: number[], a: number, b: number, c: number) => {
  'worklet';
  return cross(flat, a, b, flat[c * 2], flat[c * 2 + 1]) > 0;
};

/**
 * The triangles, as three point numbers each, whose outer side faces the reader (`outer`), or
 * whose inner side does, of the columns `from` one `to` another. Without a depth buffer, this and the order of drawing hide the rest.
 */
export function facing(
  flat: number[],
  grid: Grid,
  outer: boolean,
  from = 0,
  to = grid.cols,
): number[] {
  'worklet';
  const index: number[] = [];
  const down = grid.rows + 1;
  for (let i = from; i < to; i++)
    for (let j = 0; j < grid.rows; j++) {
      const a = i * down + j;
      const b = a + down;
      if (faces(flat, a, b, b + 1) === outer) index.push(a, b, b + 1);
      if (faces(flat, a, b + 1, a + 1) === outer) index.push(a, b + 1, a + 1);
    }
  return index;
}

/**
 * The points these triangles use, each once, and the triangles by their places in that list. Handing
 * a point to the drawing costs more than working it out, and half of a book faces away.
 */
export function onlySeen(index: number[]): { used: number[]; index: number[] } {
  'worklet';
  const used: number[] = [];
  const places: number[] = [];
  const again: number[] = [];
  for (const k of index) {
    let place = places[k];
    if (place === undefined) {
      place = used.length;
      places[k] = place;
      used.push(k);
    }
    again.push(place);
  }
  return { used, index: again };
}

/**
 * How lit each point is, 0 to 1: a warm lamp up and to the left, and plenty of light all round.
 * `outer` is the side that is seen, as in `facing`. With `only`, just those points, in that order.
 */
export function shade(
  points: number[],
  grid: Grid,
  pose: BookPose,
  outer = true,
  only: readonly number[] | null = null,
): number[] {
  'worklet';
  const side = outer ? 1 : -1;
  const ca = Math.cos(pose.turn * RAD);
  const sa = Math.sin(pose.turn * RAD);
  const ct = Math.cos(pose.tilt * RAD);
  const st = Math.sin(pose.tilt * RAD);
  const down = grid.rows + 1;
  const light: number[] = [];
  const count = only ? only.length : (grid.cols + 1) * down;
  for (let n = 0; n < count; n++) {
    const k = only ? only[n] : n;
    const j = k % down;
    const i = (k - j) / down;
    const l = (Math.max(0, i - 1) * down + j) * 3;
    const r = (Math.min(grid.cols, i + 1) * down + j) * 3;
    const t = (i * down + Math.max(0, j - 1)) * 3;
    const b = (i * down + Math.min(grid.rows, j + 1)) * 3;
    const ux = points[r] - points[l];
    const uy = points[r + 1] - points[l + 1];
    const uz = points[r + 2] - points[l + 2];
    const vx = points[b] - points[t];
    const vy = points[b + 1] - points[t + 1];
    const vz = points[b + 2] - points[t + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const x = nx * ca + nz * sa;
    const back = nz * ca - nx * sa;
    const y = ny * ct + back * st;
    const z = back * ct - ny * st;
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    // The lamp's direction is (-0.5, -0.8, 1), 1.375 long.
    const toLamp = (side * (-0.5 * x - 0.8 * y + z)) / (1.375 * size);
    light.push(Math.min(1, 0.7 + 0.42 * Math.max(0, toLamp)));
  }
  return light;
}

const covers = (flat: number[], index: number[], x: number, y: number) => {
  'worklet';
  for (let k = 0; k < index.length; k += 3) {
    const a = cross(flat, index[k], index[k + 1], x, y);
    const b = cross(flat, index[k + 1], index[k + 2], x, y);
    const c = cross(flat, index[k + 2], index[k], x, y);
    if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0))
      return true;
  }
  return false;
};

/**
 * How far page `i` is turned, in degrees, when the book is open `at` a page (1.5: page 1 half
 * turned). `fold` goes from 1 to 0 as the book closes, and lays every page back.
 */
export function leafTurn(i: number, at: number, fold: number): number {
  'worklet';
  return Math.max(0, Math.min(1, at - i)) * BOOK.turned * fold;
}

/** Where the book is open while a finger drags from page `from`; `across` turns a whole page. */
export function dragPages(
  from: number,
  count: number,
  dx: number,
  across: number,
): number {
  'worklet';
  const moved = Math.max(-1, Math.min(1, -dx / across));
  return Math.max(0, Math.min(count - 1, from + moved));
}

/**
 * The outline a sheet is cut to, as an SVG path: a slow wobble, a fine tremble, rounded corners and
 * a few chips, always inside `wide` × `tall`. The more worn, the further in it strays.
 */
export function wornOutline(
  wide: number,
  tall: number,
  wear: number,
  seed: string,
): string {
  const random = seeded(`${seed} edge`);
  const loose = 0.25 + 0.75 * wear;
  const round = 2 + 5 * wear;
  const slow = unevenWave(random, 46);
  const fine = unevenWave(random, 5);
  const around = 2 * (wide + tall);
  const chips = Array.from({ length: Math.round(9 * loose) }, () => ({
    at: random() * around,
    half: 2 + random() * 5,
    deep: 1 + random() * 3.4 * loose,
  }));
  const parts: string[] = [];
  for (let p = 0; p < around; p += 1.5) {
    let inset = loose * (0.9 + 0.8 * slow(p) + 0.55 * fine(p));
    for (const { at, half, deep } of chips)
      inset += deep * Math.max(0, 1 - Math.abs(p - at) / half);
    inset = Math.max(0.1, inset);
    let x: number;
    let y: number;
    if (p < wide) [x, y] = [p, inset];
    else if (p < wide + tall) [x, y] = [wide - inset, p - wide];
    else if (p < 2 * wide + tall) [x, y] = [2 * wide + tall - p, tall - inset];
    else [x, y] = [inset, around - p];
    // Corners are rubbed round.
    const cx = x < wide / 2 ? round : wide - round;
    const cy = y < tall / 2 ? round : tall - round;
    const inCorner =
      Math.min(x, wide - x) < round && Math.min(y, tall - y) < round;
    const far = Math.hypot(x - cx, y - cy);
    if (inCorner && far > round) {
      x = cx + ((x - cx) * round) / far;
      y = cy + ((y - cy) * round) / far;
    }
    parts.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${parts.join('L')}Z`;
}

/** The colour of a side with no photo, from pixels (r, g, b, a) of the cover beside it. */
export function sideTone(pixels: ArrayLike<number>): {
  side: [number, number, number];
  /** Whether words on it are pale, to show. */
  pale: boolean;
} {
  const sum: [number, number, number] = [0, 0, 0];
  const count = Math.max(1, Math.floor(pixels.length / 4));
  for (let k = 0; k + 3 < pixels.length; k += 4)
    for (let c = 0; c < 3; c++) sum[c] += pixels[k + c];
  const [r, g, b] = sum.map(v => Math.round(v / count));
  return { side: [r, g, b], pale: 0.299 * r + 0.587 * g + 0.114 * b < 140 };
}

export type BookLayer =
  | 'inside'
  | 'pages'
  | 'outside'
  /** The back with the spine, and the front, by themselves. */
  | 'back inside'
  | 'back outside'
  | 'front outside'
  | 'front inside';

/** Which side of the cover a layer is, and which of its columns. */
export function coverLayer(model: BookModel, layer: BookLayer) {
  'worklet';
  const { cover, spineTo } = model;
  return {
    outer:
      layer === 'outside' ||
      layer === 'back outside' ||
      layer === 'front outside',
    from: layer === 'front outside' || layer === 'front inside' ? spineTo : 0,
    to:
      layer === 'back inside' || layer === 'back outside'
        ? spineTo
        : cover.cols,
  };
}

/** What to draw first and last, in place of a depth buffer, with the front opened by `open` degrees. */
export function drawOrder(open: number): BookLayer[] {
  'worklet';
  return open < 90
    ? ['inside', 'pages', 'outside']
    : // Past upright the front lies over the spine, and the spine beside the pages.
      ['back inside', 'pages', 'back outside', 'front outside', 'front inside'];
}

/** What is under a place on the canvas while the book is closed. */
export function bookPartAt(
  model: BookModel,
  pose: BookPose,
  x: number,
  y: number,
): 'cover' | 'pages' | null {
  'worklet';
  const cover = project(coverPoints(model, 0), pose);
  if (covers(cover, facing(cover, model.cover, true), x, y)) return 'cover';
  const block = project(blockPoints(model, 0), pose);
  if (covers(block, facing(block, model.block, true), x, y)) return 'pages';
  for (const front of [true, false]) {
    const face = project(facePoints(model, front, 0), pose);
    if (covers(face, facing(face, model.face, front), x, y)) return 'pages';
  }
  // The inside of a cover's rim, beyond the pages.
  return covers(cover, facing(cover, model.cover, false), x, y)
    ? 'cover'
    : null;
}

/** How far from the thin page edges a finger still counts as on them. */
const NEAR_PAGES = 10;

/** What a tap opens: the pages when it is on or beside their edges, else what is under it. */
export function partTapped(
  model: BookModel,
  pose: BookPose,
  x: number,
  y: number,
): 'cover' | 'pages' | null {
  'worklet';
  for (const [dx, dy] of [
    [0, 0],
    [-NEAR_PAGES, 0],
    [NEAR_PAGES, 0],
    [0, -NEAR_PAGES],
    [0, NEAR_PAGES],
  ])
    if (bookPartAt(model, pose, x + dx, y + dy) === 'pages') return 'pages';
  return bookPartAt(model, pose, x, y);
}

/** How far the closed book tips toward you when turned by `turn` degrees: flat when it faces you. */
export function tiltAt(turn: number): number {
  'worklet';
  return (BOOK.tilt * Math.min(BOOK.rest, Math.abs(turn))) / BOOK.rest;
}

/** A turn as the one it looks like, from -180 to 180 degrees. */
export function asTurned(turn: number): number {
  'worklet';
  return ((((turn + 180) % 360) + 360) % 360) - 180;
}

/** The scale at which its front, which is nearer than its middle, is `wide` points wide. */
export function scaleForFront(depth: number, wide: number): number {
  'worklet';
  const near = wide / BOOK.width;
  return (near * BOOK.eye) / (BOOK.eye + (near * depth) / 2);
}
