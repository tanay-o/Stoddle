// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Draws the stationery packages and what comes out of them (1.2, F24). Everything here can run on the
 * UI thread, for every frame. There is no depth buffer: things are drawn from the back to the front.
 *
 * What is made for one drawing is let go straight after it, or a long look at the store would fill
 * the memory before JavaScript cleans up.
 */
import {
  BlendMode,
  ClipOp,
  Skia,
  VertexMode,
} from '@shopify/react-native-skia';
import type { SkCanvas, SkPoint, SkShader } from '@shopify/react-native-skia';

import { facing } from '../domain/book3d';
import type { Grid } from '../domain/book3d';
import {
  furthestFirst,
  packageSpot,
  stationerySpot,
} from '../domain/stationeryStore';
import type { PackageSpot, Spot } from '../domain/stationeryStore';
import {
  facingOf,
  folded,
  lit,
  onCanvas,
  placed,
  pointAt,
  within,
} from '../domain/solids';
import type { Place } from '../domain/solids';
import { stationeryMaterials } from './stationeryMaterials';
import type { Piece, StationeryLook, StationerySkin } from './stationerySkin';

/** What a thing further away fades into, and how much: red, green, blue, amount. */
export type Fog = readonly number[];

type Bend =
  | { as: 'flat' }
  /** `puff`: how far the middle stands out when it is folded down over a full bag. */
  | {
      as: 'flap';
      height: number;
      angle: number;
      round: number;
      width: number;
      puff: number;
    }
  | { as: 'full'; width: number; height: number }
  | { as: 'pocket' }
  | { as: 'note' | 'tab'; width: number; height: number; by: number }
  | { as: 'strip'; height: number; by: number; sway: number };

const FLAT: Bend = { as: 'flat' };
const ONE: Grid = { cols: 1, rows: 1 };
const PLAIN = [0, 0, 0, 0];

const clamp = (x: number) => {
  'worklet';
  return Math.max(0, Math.min(1, x));
};
const smooth = (x: number) => {
  'worklet';
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
/** 0 at both ends and 1 in the middle, but rising fast: how paper stands out over something. */
const round = (x: number) => {
  'worklet';
  return Math.pow(Math.max(0, Math.sin(Math.PI * clamp(x))), 0.6);
};

/** Where the point `x`, `y` of a sheet is when the sheet is bent. */
const bent = (bend: Bend, x: number, y: number): number[] => {
  'worklet';
  if (bend.as === 'flap') {
    const { up, out } = folded(bend.height - y, bend.angle, bend.round);
    return [x, -up, out + bend.puff * round(x / bend.width)];
  }
  if (bend.as === 'full')
    return [
      x,
      y,
      13 *
        round(x / bend.width) *
        Math.sin(Math.PI * clamp((y / bend.height) * 0.86 + 0.1)),
    ];
  if (bend.as === 'pocket')
    return [
      x,
      y,
      2.5 * Math.sin(Math.PI * clamp(x / 131)) -
        9 * Math.pow(smooth((y - 44) / 18), 2),
    ];
  if (bend.as === 'note') {
    const u = x / bend.width - 0.5;
    const v = y / bend.height;
    return [x, y - v * v * 2 * bend.by, (v * v * 17 + u * u * 9 * v) * bend.by];
  }
  if (bend.as === 'tab')
    return [
      x,
      y,
      Math.pow(Math.max(0, x / bend.width - 0.3), 2) * 22 * bend.by,
    ];
  if (bend.as === 'strip') {
    const v = y / bend.height;
    return [
      x + Math.sin(v * 4 + bend.sway) * 3 * bend.by,
      y,
      (Math.sin(v * 5 + bend.sway) * 7 + x * 0.12 * Math.sin(v * 3)) * bend.by,
    ];
  }
  return [x, y, 0];
};

/** One sheet, both its sides. `light` is how much the lamp shades it; an `owned` shader is let go after. */
const drawSheet = (
  canvas: SkCanvas,
  place: Place,
  box: { left: number; top: number; width: number; height: number },
  shader: SkShader,
  owned: boolean,
  bend: Bend,
  grid: Grid,
  light: number,
  alpha: number,
) => {
  'worklet';
  const points: number[] = [];
  const flat: number[] = [];
  const at: SkPoint[] = [];
  const places: SkPoint[] = [];
  for (let i = 0; i <= grid.cols; i++)
    for (let j = 0; j <= grid.rows; j++) {
      const x = box.left + (box.width * i) / grid.cols;
      const y = box.top + (box.height * j) / grid.rows;
      const [bx, by, bz] = bent(bend, x, y);
      const point = pointAt(place, bx, by, bz);
      const seen = onCanvas(point);
      points.push(point[0], point[1], point[2]);
      flat.push(seen.x, seen.y);
      at.push(seen);
      places.push({ x, y });
    }
  const shades = light > 0 ? lit(points, grid) : null;
  const colours = at.map((_, k) => {
    const l = shades ? 1 + (shades[k] - 1) * light : 1;
    return Float32Array.of(l, l, l, alpha);
  });
  // The side turned away first, so a sheet that bends over itself covers its own far side.
  const index = [...facing(flat, grid, false), ...facing(flat, grid, true)];
  const vertices = Skia.MakeVertices(
    VertexMode.Triangles,
    at,
    places,
    colours,
    index,
  );
  const paint = Skia.Paint();
  paint.setShader(shader);
  canvas.drawVertices(vertices, BlendMode.Modulate, paint);
  vertices.dispose();
  paint.dispose();
  if (owned) shader.dispose();
};

const roomOf = ({ width, height, pad }: Piece) => {
  'worklet';
  return {
    left: -pad,
    top: -pad,
    width: width + pad * 2,
    height: height + pad * 2,
  };
};

interface Paper {
  fog: Fog;
  bend?: Bend;
  grid?: Grid;
  light?: number;
  tooth?: number;
  gloss?: number;
  /** A note's, tab's or strip's own colour: red, green and blue. */
  tint?: readonly number[];
  finish?: number;
}

const drawPaper = (canvas: SkCanvas, place: Place, piece: Piece, o: Paper) => {
  'worklet';
  const { tint } = o;
  const shader = stationeryMaterials.paper!.makeShaderWithChildren(
    [
      ...facingOf(place),
      ...o.fog,
      ...(tint ? [tint[0], tint[1], tint[2], 1] : PLAIN),
      o.finish ?? 0,
      o.tooth ?? 0.12,
      o.gloss ?? 0,
      piece.width / 2,
      piece.height / 2,
    ],
    [piece.shader],
  );
  drawSheet(
    canvas,
    place,
    roomOf(piece),
    shader,
    true,
    o.bend ?? FLAT,
    o.grid ?? ONE,
    o.light ?? 1,
    1,
  );
};

/** A soft shadow lying on what is behind. */
const drawShadow = (
  canvas: SkCanvas,
  place: Place,
  piece: Piece,
  alpha: number,
) => {
  'worklet';
  if (alpha > 0.01)
    drawSheet(
      canvas,
      place,
      roomOf(piece),
      piece.shader,
      false,
      FLAT,
      ONE,
      0,
      alpha,
    );
};

/** Card is thick: its darker edge shows a little behind it. */
const drawCard = (
  canvas: SkCanvas,
  place: Place,
  piece: Piece,
  edge: readonly number[],
  thick: number,
  o: Paper,
) => {
  'worklet';
  drawPaper(canvas, within(place, placed(0.3, 0.5, -thick)), piece, {
    ...o,
    fog: [edge[0], edge[1], edge[2], 1],
    light: 1,
  });
  drawPaper(canvas, place, piece, o);
};

const drawSnap = (canvas: SkCanvas, place: Place, stud: number, fog: Fog) => {
  'worklet';
  const r = 6.6;
  for (let k = 0; k < 3; k++) {
    const slice = within(place, placed(0, 0, k * 0.9));
    drawSheet(
      canvas,
      slice,
      { left: -r - 1, top: -r - 1, width: r * 2 + 2, height: r * 2 + 2 },
      stationeryMaterials.brass!.makeShader([
        ...facingOf(slice),
        ...fog,
        r,
        stud,
      ]),
      true,
      FLAT,
      ONE,
      0,
      1,
    );
  }
};

/** Where a thing fixed to a flap `along` its length is, facing out whichever way the flap lies. */
const onFlap = (
  hung: Place,
  x: number,
  along: number,
  angle: number,
  roundness: number,
  lift: number,
): Place => {
  'worklet';
  const { up, out } = folded(along, angle, roundness);
  return within(
    hung,
    placed(x, -up, out + lift, angle > 1.6 ? angle - Math.PI : angle),
  );
};

/** The card's darker edges. */
const EDGE = { back: [0.231, 0.484, 0.426], pocket: [0.564, 0.195, 0.114] };

const drawPouch = (
  canvas: SkCanvas,
  skin: StationerySkin['pouch'],
  whole: Place,
  open: number,
  out: number,
  fog: Fog,
) => {
  'worklet';
  const angle = 3.094 + (0.13 - 3.094) * smooth(open);
  const down = angle > 1.6;
  const back = within(whole, placed(-62, -40, -5));
  drawCard(canvas, back, skin.card, EDGE.back, 1.5, { fog });
  const flap = () => {
    'worklet';
    drawCard(canvas, back, skin.flap, EDGE.back, down ? -1.3 : 1.3, {
      fog,
      grid: { cols: 1, rows: 14 },
      bend: {
        as: 'flap',
        height: 62,
        angle,
        round: 15,
        width: 124,
        puff: 0,
      },
    });
    drawSnap(canvas, onFlap(back, 62, 53, angle, 15, 0), down ? 1 : 0, fog);
  };
  if (!down) flap();
  const lies = [0, 3, 6, 9.5, 13];
  for (let i = 0; i < lies.length; i++) {
    const sheet = within(
      back,
      placed(
        9 + (i % 2) * 1.2,
        8 + lies[i] - out * (20 - i * 2),
        1.4 + i * 1.1,
        0,
        0,
        i % 2 ? 0.008 : -0.008,
      ),
    );
    drawShadow(
      canvas,
      within(sheet, placed(0, -1.6, -0.6)),
      skin.sheetShadow,
      0.8,
    );
    drawPaper(canvas, sheet, skin.sheets[i], { fog, tooth: 0.1 });
  }
  const pocket = within(back, placed(-3.5, 26, 11));
  drawShadow(
    canvas,
    within(pocket, placed(0, -3, -1.5)),
    skin.frontShadow,
    0.9,
  );
  drawCard(canvas, pocket, skin.front, EDGE.pocket, 1.3, {
    fog,
    grid: { cols: 8, rows: 12 },
    bend: { as: 'pocket' },
  });
  drawSnap(canvas, within(pocket, placed(65.5, 12, 3)), 1, fog);
  if (down) {
    drawShadow(
      canvas,
      within(back, placed(0, -1, 15.5)),
      skin.flapShadow,
      0.75 * smooth((angle - 2.2) / 0.8),
    );
    flap();
  }
};

const drawCloudy = (
  canvas: SkCanvas,
  place: Place,
  skin: StationerySkin['bag'],
  outline: Piece,
  uniforms: readonly number[],
  fog: Fog,
  light: number,
  bend: Bend,
  grid: Grid,
) => {
  'worklet';
  drawSheet(
    canvas,
    place,
    roomOf(outline),
    stationeryMaterials.cloudy!.makeShaderWithChildren(
      [...facingOf(place), ...fog, ...uniforms],
      [skin.stripsBlurred.shader, skin.strips.shader, outline.shader],
    ),
    true,
    bend,
    grid,
    light,
    1,
  );
};

const drawBag = (
  canvas: SkCanvas,
  skin: StationerySkin['bag'],
  whole: Place,
  open: number,
  out: number,
  fog: Fog,
) => {
  'worklet';
  const angle = 3.047 + (0.3 - 3.047) * smooth(open * 1.5);
  const down = angle > 1.6;
  const bag = within(whole, placed(-58, -70, -6));
  const slid = out * 34 + smooth(open) * 20;
  // Seen at a slant, what is in the bag moves against the paper over it.
  const n = facingOf(whole);
  const leanX = (9 * n[5]) / n[2];
  const leanY = (9 * n[8]) / n[2];
  drawCloudy(
    canvas,
    bag,
    skin,
    skin.outline,
    [slid, leanX, leanY, 0.66, 0],
    fog,
    0.35,
    FLAT,
    ONE,
  );
  const flap = () => {
    'worklet';
    if (down)
      drawShadow(
        canvas,
        within(bag, placed(0, 1.5, 14)),
        skin.flapShadow,
        0.7 * smooth((angle - 2.2) / 0.8),
      );
    drawCloudy(
      canvas,
      bag,
      skin,
      skin.flap,
      [slid, leanX, leanY, down ? 0.62 : 0.74, 0],
      fog,
      0.55,
      {
        as: 'flap',
        height: 38,
        angle,
        round: 9,
        width: 116,
        puff: 8.5 * smooth((angle - 1.6) / 0.6),
      },
      { cols: 8, rows: 12 },
    );
    const seal = within(
      onFlap(bag, 58, 24, angle, 9, down ? 9.9 : -1.4),
      placed(-23, down ? -9 : -23, 0),
    );
    if (down)
      drawShadow(
        canvas,
        within(seal, placed(1.2, 2.2, -1)),
        skin.sealShadow,
        1,
      );
    drawPaper(canvas, seal, skin.seal, { fog, tooth: 0.16 });
  };
  if (!down) flap();
  if (slid > 8) {
    // What stands out of the bag is sharp: drawn only above its mouth.
    const a = onCanvas(pointAt(bag, -60, 0, 6));
    const b = onCanvas(pointAt(bag, 176, 0, 6));
    const above = Skia.Path.Polygon(
      [a, b, { x: b.x, y: b.y - 400 }, { x: a.x, y: a.y - 400 }],
      true,
    );
    canvas.save();
    canvas.clipPath(above, ClipOp.Intersect, true);
    drawPaper(canvas, within(bag, placed(2, 2 - slid, 5)), skin.strips, {
      fog,
      tooth: 0.1,
    });
    canvas.restore();
    above.dispose();
  }
  const full: Bend = { as: 'full', width: 116, height: 140 };
  drawCloudy(
    canvas,
    bag,
    skin,
    skin.outline,
    [slid, leanX, leanY, 0.5, 1],
    fog,
    0.4,
    full,
    { cols: 14, rows: 12 },
  );
  drawPaper(canvas, within(bag, placed(0, 0, 0.6)), skin.print, {
    fog,
    bend: full,
    grid: { cols: 10, rows: 10 },
    light: 0.3,
    tooth: 0.1,
  });
  if (down) flap();
};

/** Draws a note, tab or strip with its middle at `place`. `by` is how much it bends: 0 lies flat. */
const drawLook = (
  canvas: SkCanvas,
  place: Place,
  { kind, piece, tint, finish }: StationeryLook,
  by: number,
  sway: number,
  fog: Fog,
) => {
  'worklet';
  const { width, height } = piece;
  const corner = within(place, placed(-width / 2, -height / 2));
  const made = finish === 'neon' ? 1 : finish === 'glitter' ? 2 : 0;
  // Neon paper hardly shades.
  const own = { fog, tint, finish: made, light: made === 1 ? 0.45 : 1 };
  if (kind === 'note')
    drawPaper(canvas, corner, piece, {
      ...own,
      tooth: 0.1,
      grid: { cols: 10, rows: 10 },
      bend: { as: 'note', width, height, by },
    });
  else if (kind === 'tab')
    drawPaper(canvas, corner, piece, {
      ...own,
      tooth: 0.03,
      gloss: 0.55,
      grid: { cols: 10, rows: 2 },
      bend: { as: 'tab', width, height, by },
    });
  else
    drawPaper(canvas, corner, piece, {
      ...own,
      tooth: 0.14,
      grid: { cols: 3, rows: 16 },
      bend: { as: 'strip', height, by, sway },
    });
};

/**
 * A note, tab or strip lying flat, with its middle at `x`, `y`: for a page. `look` comes from `stationeryLook`; at
 * `scale` 1 it is as large as its picture (`NOTE`, `TAB` and `STRIP` in `stationerySkin.ts`).
 */
export function drawStationery(
  canvas: SkCanvas,
  look: StationeryLook,
  at: { x: number; y: number; scale: number; roll?: number },
) {
  'worklet';
  canvas.save();
  canvas.translate(at.x, at.y);
  canvas.scale(at.scale, at.scale);
  drawLook(canvas, placed(0, 0, 0, 0, 0, at.roll ?? 0), look, 0, 0, PLAIN);
  canvas.restore();
}

const drawGround = (
  canvas: SkCanvas,
  piece: Piece,
  x: number,
  y: number,
  width: number,
  alpha: number,
) => {
  'worklet';
  if (alpha < 0.01 || width < 1) return;
  canvas.save();
  canvas.translate(x - width / 2, y - 12);
  canvas.scale(width / piece.width, 24 / piece.height);
  const paint = Skia.Paint();
  paint.setShader(piece.shader);
  paint.setAlphaf(alpha);
  canvas.drawRect(Skia.XYWHRect(0, 0, piece.width, piece.height), paint);
  paint.dispose();
  canvas.restore();
};

/** One package at `spot`; 0 is the pouch and 1 the bag. */
export function drawPackage(
  canvas: SkCanvas,
  skin: StationerySkin,
  i: number,
  spot: PackageSpot,
  page: readonly number[],
  ground: number,
) {
  'worklet';
  const { x, y, z, tilt, turn, scale, faded, open, out } = spot;
  if (scale < 0.02) return;
  const fog = [page[0], page[1], page[2], faded];
  const near = onCanvas([x, 0, z]).x;
  drawGround(
    canvas,
    skin.ground,
    near,
    136 + z * 0.16,
    150 * scale * (1 + z / 900),
    ground,
  );
  const place = placed(x, y, z, tilt, turn, 0, scale);
  if (i === 0) drawPouch(canvas, skin.pouch, place, open, out, fog);
  else drawBag(canvas, skin.bag, place, open, out, fog);
}

/** What is seen of the store: numbers that change as it moves, and what is in the open package. */
export interface StoreView {
  /** Which package is in front, and which is open. */
  packageAt: number;
  chosen: number;
  stage: number;
  /** Which colour is in front. */
  colourAt: number;
  looks: readonly StationeryLook[];
  /** The page's own colour, which further things fade into. */
  page: readonly number[];
}

/** The whole store, round the middle of the canvas, in the stage's points. */
export function drawStore(
  canvas: SkCanvas,
  skin: StationerySkin,
  { packageAt, chosen, stage, colourAt, looks, page }: StoreView,
) {
  'worklet';
  const packages = [0, 1].map(i => packageSpot(i, packageAt, stage, chosen));
  const ground = 0.34 * (1 - smooth(stage * 1.5));
  for (const i of furthestFirst(packages))
    drawPackage(canvas, skin, i, packages[i], page, ground);
  if (stage <= 0) return;
  const spots: Spot[] = looks.map((look, i) =>
    stationerySpot(i, colourAt, stage, look.kind),
  );
  for (const i of furthestFirst(spots)) {
    const { x, y, z, tilt, turn, scale, faded } = spots[i];
    if (scale < 0.02) continue;
    drawLook(
      canvas,
      placed(x, y, z, tilt, turn, Math.sin(i * 2.1) * 0.06, scale),
      looks[i],
      1,
      i,
      [page[0], page[1], page[2], faded],
    );
  }
}
