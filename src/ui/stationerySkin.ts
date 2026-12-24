// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pictures the stationery packages are covered in (1.2, F24), painted once when the store opens:
 * card, printed words, the strips in the bag, their blur, and soft shadows. A note's, tab's or strip's own picture
 * holds only its shape, so one serves all 18 colours.
 */
import {
  BlendMode,
  ClipOp,
  FilterMode,
  MipmapMode,
  PaintStyle,
  Skia,
  TileMode,
} from '@shopify/react-native-skia';
import type {
  SkCanvas,
  SkImage,
  SkPaint,
  SkPath,
  SkShader,
} from '@shopify/react-native-skia';

import { NOTE_SHAPES, stationeryColour } from '../domain/stationery';
import type {
  Finish,
  NoteShape,
  Stationery,
  StationeryKind,
} from '../domain/stationery';
import { painted } from './painted';
import { stationeryLettering } from './stationeryLettering';
import { stationeryCard } from './theme';

/** A picture `width` × `height` points with an empty `pad` round it, so its edges stay smooth. */
export interface Piece {
  shader: SkShader;
  width: number;
  height: number;
  pad: number;
}
interface Painting extends Piece {
  image: SkImage;
  scale: number;
}
const PAD = 3;

const paintOf = (colour: string, alpha = 1): SkPaint => {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(colour));
  paint.setAlphaf(paint.getColor()[3] * alpha);
  return paint;
};
const lineOf = (colour: string, wide: number): SkPaint => {
  const paint = paintOf(colour);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(wide);
  return paint;
};
const path = (d: string): SkPath => {
  const made = Skia.Path.MakeFromSVGString(d);
  if (!made) throw new Error('a stationery outline can’t be read');
  return made;
};
/** Colours running down from `top` to `bottom`. */
const fade = (top: number, bottom: number, stops: [number, string][]) => {
  const paint = paintOf('#000');
  paint.setShader(
    Skia.Shader.MakeLinearGradient(
      { x: 0, y: top },
      { x: 0, y: bottom },
      stops.map(([, colour]) => Skia.Color(colour)),
      stops.map(([at]) => at),
      TileMode.Clamp,
    ),
  );
  return paint;
};

function asPiece(
  image: SkImage,
  width: number,
  height: number,
  pad: number,
  scale: number,
): Painting {
  const matrix = Skia.Matrix();
  matrix.translate(-pad, -pad);
  matrix.scale(1 / scale, 1 / scale);
  return {
    image,
    width,
    height,
    pad,
    scale,
    shader: image.makeShaderOptions(
      TileMode.Decal,
      TileMode.Decal,
      FilterMode.Linear,
      MipmapMode.None,
      matrix,
    ),
  };
}

function piece(
  width: number,
  height: number,
  scale: number,
  draw: (canvas: SkCanvas) => void,
  pad = PAD,
): Painting {
  const image = painted(width + pad * 2, height + pad * 2, scale, canvas => {
    canvas.translate(pad, pad);
    draw(canvas);
  });
  return asPiece(image, width, height, pad, scale);
}

/** The same picture out of focus; in one `colour`, it is that thing's shadow. */
function outOfFocus(from: Painting, blur: number, colour?: string): Painting {
  const { width, height, scale } = from;
  const pad = from.pad + blur * 2.6;
  const image = painted(width + pad * 2, height + pad * 2, scale, canvas => {
    const paint = Skia.Paint();
    const soft = Skia.ImageFilter.MakeBlur(blur, blur, TileMode.Decal, null);
    paint.setImageFilter(soft);
    if (colour)
      paint.setColorFilter(
        Skia.ColorFilter.MakeBlend(Skia.Color(colour), BlendMode.SrcIn),
      );
    canvas.translate(pad - from.pad, pad - from.pad);
    canvas.saveLayer(paint);
    canvas.scale(1 / scale, 1 / scale);
    canvas.drawImage(from.image, 0, 0);
    canvas.restore();
  });
  return asPiece(image, width, height, pad, scale);
}

/** A strip's outline: cut with pinking shears at both ends. */
function pinked(width: number, height: number): SkPath {
  const teeth = 6;
  const deep = 3;
  let d = `M0 ${deep}`;
  for (let i = 0; i < teeth; i++)
    d += `L${(width * (i + 0.5)) / teeth} 0L${
      (width * (i + 1)) / teeth
    } ${deep}`;
  d += `L${width} ${height - deep}`;
  for (let i = teeth; i > 0; i--)
    d += `L${(width * (i - 0.5)) / teeth} ${height}L${
      (width * (i - 1)) / teeth
    } ${height - deep}`;
  return path(`${d}Z`);
}

export const NOTE = { width: 100, height: 96 } as const;
export const TAB = { width: 74, height: 46 } as const;
export const STRIP = { width: 30, height: 152 } as const;

/** Red is its shade, green how white it is: `stationeryMaterials.paper` gives it a colour. */
const SHADE = { top: '#5E0000', plain: '#800000', foot: '#A60000' };

function notePiece(shape: NoteShape): Piece {
  const { width, height } = NOTE;
  return piece(width, height, 3.2, canvas => {
    canvas.scale(width, height);
    canvas.drawPath(
      path(NOTE_SHAPES[shape].path),
      fade(0, 1, [
        [0, SHADE.top],
        [0.2, SHADE.plain],
        [1, SHADE.foot],
      ]),
    );
  });
}

function tabPiece(): Piece {
  const { width, height } = TAB;
  return piece(width, height, 3.4, canvas => {
    const outline = path(
      `M2 0H${width - 11}A11 11 0 0 1 ${width} 11V${height - 11}A11 11 0 0 1 ${
        width - 11
      } ${height}H2A2 2 0 0 1 0 ${height - 2}V2A2 2 0 0 1 2 0Z`,
    );
    canvas.drawPath(outline, paintOf(SHADE.plain));
    canvas.clipPath(outline, ClipOp.Intersect, true);
    // The clear end, which goes on the page.
    canvas.drawRect(
      Skia.XYWHRect(0, 0, width * 0.42, height),
      paintOf('#80B800'),
    );
    canvas.drawRect(
      Skia.XYWHRect(width * 0.42, 0, 0.8, height),
      paintOf('#400000'),
    );
  });
}

function stripPiece(): Piece {
  const { width, height } = STRIP;
  return piece(width, height, 3, canvas =>
    canvas.drawPath(
      pinked(width, height),
      fade(0, height, [
        [0, SHADE.foot],
        [0.6, SHADE.plain],
        [1, SHADE.top],
      ]),
    ),
  );
}

/** One piece of stationery, ready to draw: its shape's picture, its colour and what it is made of. */
export interface StationeryLook {
  kind: StationeryKind;
  piece: Piece;
  tint: readonly number[];
  finish: Finish;
}
const pieces = new Map<string, Piece>();

/** How a piece of stationery looks. Its shape is painted the first time, then kept: there are only ten. */
export function stationeryLook(item: Stationery): StationeryLook {
  const { kind, colour } = item;
  const key = item.kind === 'note' ? item.shape : kind;
  let shape = pieces.get(key);
  if (!shape) {
    if (item.kind === 'note') shape = notePiece(item.shape);
    else shape = kind === 'tab' ? tabPiece() : stripPiece();
    pieces.set(key, shape);
  }
  const { tint, finish } = stationeryColour(colour);
  return { kind, piece: shape, tint, finish };
}

const IN_BAG = [
  { colour: 'neon-Pink', x: 22, y: 70, turn: -3.4 },
  { colour: 'normal-Blue', x: 88, y: 62, turn: 5.7 },
  { colour: 'glitter-Gold', x: 54, y: 58, turn: -9.2 },
  { colour: 'neon-Green', x: 74, y: 84, turn: 18.3 },
  { colour: 'normal-Peach', x: 38, y: 78, turn: 6.9 },
  { colour: 'neon-Orange', x: 94, y: 92, turn: -6.9 },
  { colour: 'normal-Lilac', x: 60, y: 96, turn: -24 },
];

function paintPouch() {
  const { back, pocket, foil } = stationeryCard;
  const card = piece(124, 88, 3, canvas => {
    canvas.drawPath(
      path('M0 0H124V83A5 5 0 0 1 119 88H5A5 5 0 0 1 0 83Z'),
      paintOf(back),
    );
    canvas.drawRect(Skia.XYWHRect(0, 3, 124, 0.7), paintOf('#000', 0.11));
    canvas.drawRect(Skia.XYWHRect(0, 7, 124, 0.7), paintOf('#fff', 0.25));
  });
  const flapShape = path(
    'M0 62V47Q0 41 5 38L52 3Q62 -2 72 3L119 38Q124 41 124 47V62Z',
  );
  const flap = piece(124, 62, 3, canvas => {
    canvas.drawPath(flapShape, paintOf(back));
    canvas.clipPath(flapShape, ClipOp.Intersect, true);
    canvas.drawRect(
      Skia.XYWHRect(0, 50, 124, 12),
      fade(62, 50, [
        [0, 'rgba(0,0,0,0.15)'],
        [1, 'rgba(0,0,0,0)'],
      ]),
    );
  });
  const flapDown = piece(124, 62, 2, canvas => {
    canvas.translate(0, 62);
    canvas.scale(1, -1);
    canvas.drawPath(flapShape, paintOf('#000'));
  });
  const front = piece(131, 62, 3.2, canvas => {
    const shape = path(
      'M3 62Q0 62 .3 57C4 20 30 0 65.5 0C101 0 127 20 130.7 57Q131 62 128 62Z',
    );
    canvas.drawPath(shape, paintOf(pocket));
    canvas.save();
    canvas.clipPath(shape, ClipOp.Intersect, true);
    canvas.drawRect(
      Skia.XYWHRect(0, 0, 131, 62),
      fade(0, 62, [
        [0, 'rgba(255,255,255,0.22)'],
        [0.07, 'rgba(255,255,255,0)'],
        [0.8, 'rgba(0,0,0,0)'],
        [1, 'rgba(0,0,0,0.19)'],
      ]),
    );
    canvas.restore();
    canvas.translate(65.5, 37.5);
    // Pressed in: the dark edge above, the foil under it.
    canvas.drawPath(path(stationeryLettering.pouch), paintOf('#7D1F0C', 0.4));
    canvas.translate(0, 0.5);
    canvas.drawPath(path(stationeryLettering.pouch), paintOf(foil));
    let wave = '';
    for (let i = 0; i <= 44; i++)
      wave += `${i ? 'L' : 'M'}${i - 22} ${7 + Math.sin(i * 0.72) * 1.5}`;
    canvas.drawPath(path(wave), lineOf(foil, 0.9));
  });
  const sheet = (colour: string, squared = false) =>
    piece(106, 60, 2.4, canvas => {
      canvas.drawRect(Skia.XYWHRect(0, 0, 106, 60), paintOf(colour));
      if (!squared) return;
      let lines = '';
      for (let y = 7; y < 60; y += 7) lines += `M0 ${y}H106`;
      for (let x = 7; x < 106; x += 7) lines += `M${x} 0V60`;
      canvas.drawPath(path(lines), lineOf(stationeryCard.squares, 0.5));
    });
  const top = sheet(stationeryCard.sheet, true);
  return {
    card,
    flap,
    front,
    sheets: [
      sheet(stationeryColour('normal-Blue').hex),
      sheet(stationeryColour('neon-Pink').hex),
      sheet(stationeryColour('normal-Yellow').hex),
      sheet(stationeryColour('neon-Green').hex),
      top,
    ],
    flapShadow: outOfFocus(flapDown, 2, stationeryCard.shadow),
    frontShadow: outOfFocus(front, 2.4, stationeryCard.shadow),
    sheetShadow: outOfFocus(top, 1.4, stationeryCard.shadow),
  };
}

function paintBag() {
  const strips = piece(
    112,
    136,
    3,
    canvas => {
      const cut = pinked(22, 116);
      for (const { colour, x, y, turn } of IN_BAG) {
        canvas.save();
        canvas.translate(x, y);
        canvas.rotate(turn, 0, 0);
        canvas.translate(-11, -58);
        const shadow = paintOf('#000', 0.27);
        shadow.setImageFilter(
          Skia.ImageFilter.MakeBlur(0.9, 0.9, TileMode.Decal, null),
        );
        canvas.drawPath(cut, shadow);
        canvas.drawPath(cut, paintOf(stationeryColour(colour).hex));
        canvas.restore();
      }
    },
    22,
  );
  const outline = piece(116, 140, 2.4, canvas =>
    canvas.drawPath(
      path('M0 0H116V138.5A1.5 1.5 0 0 1 114.5 140H1.5A1.5 1.5 0 0 1 0 138.5Z'),
      paintOf('#fff'),
    ),
  );
  let teeth = '';
  for (let i = 0; i <= 49; i++) teeth += `L${9 + i * 2} ${i % 2 ? 0 : 1.7}`;
  const flapShape = path(`M0 38V14L9 1.5${teeth}L107 1.5L116 14V38Z`);
  const flap = piece(116, 38, 2.8, canvas =>
    canvas.drawPath(flapShape, paintOf('#fff')),
  );
  const flapDown = piece(116, 38, 2, canvas => {
    canvas.translate(0, 38);
    canvas.scale(1, -1);
    canvas.drawPath(flapShape, paintOf('#000'));
  });
  const print = piece(116, 140, 3.4, canvas => {
    const ink = paintOf(stationeryCard.ink);
    canvas.save();
    canvas.translate(58, 78);
    canvas.rotate(-4, 0, 0);
    canvas.translate(-9, -5);
    canvas.drawPath(path(stationeryLettering.bagTop), ink);
    canvas.translate(18, 17);
    canvas.drawPath(path(stationeryLettering.bagBottom), ink);
    canvas.restore();
    for (const [x, y, size] of [
      [16, 72, 5],
      [99, 62, 4],
      [100, 94, 2.6],
      [23, 98, 2.6],
    ]) {
      let sparkle = '';
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? size * 0.32 : size;
        const a = (i * Math.PI) / 4;
        sparkle += `${i ? 'L' : 'M'}${x + Math.cos(a) * r} ${
          y + Math.sin(a) * r
        }`;
      }
      canvas.drawPath(path(`${sparkle}Z`), ink);
    }
    canvas.drawPath(
      path('M17 141.5V123A6 6 0 0 1 23 117H93A6 6 0 0 1 99 123V141.5Z'),
      paintOf(stationeryCard.label),
    );
    canvas.translate(23, 127);
    canvas.drawPath(path(stationeryLettering.labelTop), ink);
    canvas.translate(0, 8.5);
    canvas.drawPath(path(stationeryLettering.labelBottom), ink);
  });
  const seal = piece(46, 46, 3.6, canvas => {
    canvas.translate(23, 23);
    let edge = '';
    for (let i = 0; i <= 120; i++) {
      const a = (i * Math.PI) / 60;
      const r = 20.6 + Math.cos(a * 12) * 1.9;
      edge += `${i ? 'L' : 'M'}${Math.cos(a) * r} ${Math.sin(a) * r}`;
    }
    canvas.drawPath(path(`${edge}Z`), paintOf(stationeryCard.seal));
    canvas.drawCircle(0, 0, 16.4, lineOf(stationeryCard.cream, 0.9));
    canvas.translate(-11.5, -11.5);
    canvas.scale(0.23, 0.23);
    // An umbrella in the rain.
    canvas.drawPath(
      path(
        'M8 50A42 40 0 0 1 92 50C85 42 78 42 71 50C64 42 57 42 50 50C43 42 36 42 29 50C22 42 15 42 8 50Z',
      ),
      paintOf(stationeryCard.cream),
    );
    canvas.drawPath(
      path('M50 12V5M50 46V80A8.5 8.5 0 0 1 33 80'),
      lineOf(stationeryCard.cream, 5.5),
    );
    canvas.drawPath(
      path(
        'M18 63L14 74M30 62L26 73M68 62L64 73M80 63L76 74M88 74L84 85M70 84L66 95',
      ),
      lineOf(stationeryCard.cream, 4.5),
    );
  });
  return {
    strips,
    stripsBlurred: outOfFocus(strips, 2.5),
    outline,
    flap,
    print,
    seal,
    flapShadow: outOfFocus(flapDown, 2.2, stationeryCard.shadow),
    sealShadow: outOfFocus(seal, 1.6, stationeryCard.shadow),
  };
}

/** A soft round shadow for the ground under a thing. */
const paintGround = () =>
  piece(
    64,
    64,
    2,
    canvas => {
      const paint = paintOf('#000');
      paint.setShader(
        Skia.Shader.MakeRadialGradient(
          { x: 32, y: 32 },
          32,
          [1, 0.55, 0].map(a => Skia.Color(`rgba(28, 20, 12, ${a})`)),
          [0, 0.45, 1],
          TileMode.Clamp,
        ),
      );
      canvas.drawRect(Skia.XYWHRect(0, 0, 64, 64), paint);
    },
    0,
  );

export function makeStationerySkin() {
  return {
    pouch: paintPouch(),
    bag: paintBag(),
    ground: paintGround(),
  };
}
export type StationerySkin = ReturnType<typeof makeStationerySkin>;
