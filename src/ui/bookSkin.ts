// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the 3D copy is covered in (1.2, F27), painted once when it opens: the strip of card with the
 * back, spine and front, its paper inside, and the page edges. A side with no photo is drawn in the
 * cover's own colour, and its back as a printed one. Painted in memory, so the pictures can be used where the book is drawn.
 */
import {
  BlendMode,
  ClipOp,
  FilterMode,
  FontWeight,
  MipmapMode,
  Skia,
  TextAlign,
  matchFont,
} from '@shopify/react-native-skia';
import type { SkCanvas, SkImage } from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import {
  BOOK,
  LEAF,
  seeded,
  sideTone,
  unevenWave,
  wornOutline,
} from '../domain/book3d';
import type { BookModel } from '../domain/book3d';
import { cutToFit, isbnLine } from '../domain/backWords';
import {
  EAN_MODULES,
  EAN_QUIET,
  eanBars,
  eanStripes,
} from '../domain/ean13';
import { decoded, painted, pixelsOf } from './painted';
import { PICK_LOGO } from './pickLogo';
import { bookPaper } from './theme';

/** Pixels to a point: sharp on a phone, without filling its memory. */
export const SKIN_SCALE = 2.5;

export interface BookSkin {
  strip: SkImage;
  inside: SkImage;
  edges: SkImage;
  /** The paper of the block's first and last page, uncut: its edges are the block's. */
  page: SkImage;
}

export interface SkinSides {
  front: string;
  spine: string | null;
  back: string | null;
  title: string;
  author: string;
  seed: string;
  pickFor: string | null;
  /** What a drawn back says (`BackWords`), each empty when it isn't known. */
  genre: string;
  about: string;
  publisher: string;
  isbn: string;
}

const filled = (colour: string, alpha = 1) => {
  const paint = Skia.Paint();
  paint.setColor(Skia.Color(colour));
  paint.setAlphaf(alpha);
  paint.setAntiAlias(true);
  return paint;
};

/**
 * Draws the middle of `image` over a place, filling it, as the flat cover does. The place is drawn
 * `narrow` times as wide in the end, so the picture is stretched to come out true.
 */
function fill(
  canvas: SkCanvas,
  image: SkImage,
  x: number,
  wide: number,
  tall: number,
  narrow = 1,
) {
  const seen = wide * narrow;
  const scale = Math.max(seen / image.width(), tall / image.height());
  const w = seen / scale;
  const h = tall / scale;
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect((image.width() - w) / 2, (image.height() - h) / 2, w, h),
    Skia.XYWHRect(x, 0, wide, tall),
    FilterMode.Linear,
    MipmapMode.Linear,
    filled('#000'),
  );
}

export function makeSkin(model: BookModel, sides: SkinSides): BookSkin {
  const { width, height } = BOOK;
  const { depth, wear } = model;
  const wide = 2 * width + depth;
  const front = decoded(sides.front);
  if (!front) throw new Error('the copy’s cover can’t be read');
  const spine = decoded(sides.spine);
  const back = decoded(sides.back);
  const outline = Skia.Path.MakeFromSVGString(
    wornOutline(wide, height, wear, sides.seed),
  );

  // The colour of the cover beside the spine, for the sides drawn.
  const swatch = painted(4, 4, 1, canvas =>
    canvas.drawImageRect(
      front,
      Skia.XYWHRect(0, 0, front.width() * 0.08, front.height()),
      Skia.XYWHRect(0, 0, 4, 4),
      filled('#000'),
    ),
  );
  const { side, pale } = sideTone(pixelsOf(swatch));
  const ink = pale ? bookPaper.paleInk : bookPaper.darkInk;

  const strip = painted(wide, height, SKIN_SCALE, canvas => {
    if (outline) canvas.clipPath(outline, ClipOp.Intersect, true);
    canvas.drawColor(Skia.Color(`rgb(${side.join(',')})`), BlendMode.Src);
    fill(canvas, front, width + depth, width, height, model.wide);
    if (back) fill(canvas, back, 0, width, height, model.wide);
    else if (sides.pickFor !== null) pickMark(canvas, sides.pickFor, ink);
    else drawnBack(canvas, sides, ink, model.wide);
    if (spine) fill(canvas, spine, width, depth, height);
    else spineWords(canvas, sides, depth, ink);
    rubWorn(canvas, model, sides.seed);
  });
  const inside = painted(wide, height, 1, canvas => {
    if (outline) canvas.clipPath(outline, ClipOp.Intersect, true);
    canvas.drawColor(Skia.Color(bookPaper.page), BlendMode.Src);
    speckle(canvas, wide, height, sides.seed);
  });
  const edges = painted(256, 4, 1, canvas => {
    const random = seeded(`${sides.seed} pages`);
    canvas.drawColor(Skia.Color(bookPaper.page), BlendMode.Src);
    for (let x = 0; x < 256; x++)
      canvas.drawRect(
        Skia.XYWHRect(x, 0, 1, 4),
        filled(bookPaper.gap, random() * 0.7),
      );
  });
  const page = painted(LEAF.width, LEAF.height, 1, canvas => {
    canvas.drawColor(Skia.Color(bookPaper.page), BlendMode.Src);
    speckle(canvas, LEAF.width, LEAF.height, `${sides.seed} page`);
  });
  return { strip, inside, edges, page };
}

const LOGO = { size: 26, foot: 14 } as const;
const FOR = { size: 13, margin: 20, gap: 5, lines: 2 } as const;

/** At the foot of a Stoddle pick's back: whom it is for, over the Stoddle logo (1.2). */
function pickMark(canvas: SkCanvas, name: string, ink: string) {
  const { width, height } = BOOK;
  const top = height - LOGO.foot - LOGO.size;
  const logo = decoded(PICK_LOGO);
  if (logo) {
    const tint = Skia.Paint();
    tint.setAntiAlias(true);
    tint.setColorFilter(
      Skia.ColorFilter.MakeBlend(Skia.Color(ink), BlendMode.SrcIn),
    );
    canvas.drawImageRectOptions(
      logo,
      Skia.XYWHRect(0, 0, logo.width(), logo.height()),
      Skia.XYWHRect((width - LOGO.size) / 2, top, LOGO.size, LOGO.size),
      FilterMode.Linear,
      MipmapMode.Linear,
      tint,
    );
    logo.dispose();
  }
  if (!name) return;
  const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';
  // A paragraph finds one of the phone's fonts for a name in any script.
  const words = Skia.ParagraphBuilder.Make({
    textAlign: TextAlign.Center,
    maxLines: FOR.lines,
    ellipsis: '…',
  })
    .pushStyle({
      color: Skia.Color(ink),
      fontFamilies: [serif],
      fontSize: FOR.size,
    })
    .addText(`For ${name}`)
    .build();
  words.layout(width - FOR.margin * 2);
  words.paint(canvas, FOR.margin, top - FOR.gap - words.getHeight());
}

const BACK = { margin: 15, top: 18, foot: 12, gap: 9 } as const;
const BACK_TEXT = { genre: 8.5, about: 8.6, foot: 7.2, line: 1.42 } as const;
/** A bar is two pixels at `SKIN_SCALE`, so each is as wide as it should be. */
const BAR = 2 / SKIN_SCALE;
const LABEL = {
  wide: (EAN_MODULES + EAN_QUIET * 2) * BAR,
  head: 9,
  bars: 27,
  foot: 4,
  text: 5.6,
} as const;

/**
 * A back nobody photographed, as printed ones are laid out (2026-12-30): the genre, the description
 * cut at the end of a sentence, and at the foot the publisher and the barcode. What isn't known is
 * left out. Its words are drawn wider by as much as the book is drawn narrower, to come out true.
 */
function drawnBack(
  canvas: SkCanvas,
  { genre, about, publisher, isbn }: SkinSides,
  ink: string,
  narrow: number,
) {
  const { width, height } = BOOK;
  const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';
  const seen = width * narrow;
  // A paragraph finds one of the phone's fonts for words in any script.
  const words = (text: string, size: number, wide: number, bold = false) => {
    const paragraph = Skia.ParagraphBuilder.Make({
      textAlign: TextAlign.Left,
    })
      .pushStyle({
        color: Skia.Color(ink),
        fontFamilies: [serif],
        fontSize: size,
        heightMultiplier: BACK_TEXT.line,
        ...(bold ? { fontStyle: { weight: FontWeight.SemiBold } } : {}),
      })
      .addText(text)
      .build();
    paragraph.layout(wide);
    return paragraph;
  };
  const bars = isbn ? eanBars(isbn) : null;
  const labelTall = LABEL.head + LABEL.bars + LABEL.foot;
  const labelTop = height - BACK.foot - labelTall;

  canvas.save();
  canvas.scale(1 / narrow, 1);
  const wide = seen - BACK.margin * 2;
  let y: number = BACK.top;
  if (genre) {
    const head = words(genre, BACK_TEXT.genre, wide, true);
    head.paint(canvas, BACK.margin, y);
    y += head.getHeight() + BACK.gap;
  }
  const foot = publisher
    ? words(
        publisher,
        BACK_TEXT.foot,
        bars ? wide - LABEL.wide * narrow - BACK.gap : wide,
      )
    : null;
  const footTall = Math.max(bars ? labelTall : 0, foot?.getHeight() ?? 0);
  const room = height - BACK.foot - footTall - BACK.gap - y;
  const text = cutToFit(
    about,
    part => words(part, BACK_TEXT.about, wide).getHeight() <= room,
  );
  if (text) words(text, BACK_TEXT.about, wide).paint(canvas, BACK.margin, y);
  if (foot)
    foot.paint(canvas, BACK.margin, height - BACK.foot - foot.getHeight());
  canvas.restore();

  if (!bars) return;
  // On whole pixels, and unscaled: a scanner needs every bar to be as wide as the next.
  const left =
    Math.round((width - BACK.margin / narrow - LABEL.wide) * SKIN_SCALE) /
    SKIN_SCALE;
  const top = Math.round(labelTop * SKIN_SCALE) / SKIN_SCALE;
  canvas.drawRect(
    Skia.XYWHRect(left, top, LABEL.wide, labelTall),
    filled(bookPaper.label),
  );
  const black = filled(bookPaper.bars);
  black.setAntiAlias(false);
  for (const { at, wide: across } of eanStripes(bars))
    canvas.drawRect(
      Skia.XYWHRect(
        left + (EAN_QUIET + at) * BAR,
        top + LABEL.head,
        across * BAR,
        LABEL.bars,
      ),
      black,
    );
  const said = matchFont({ fontFamily: serif, fontSize: LABEL.text });
  const line = isbnLine(isbn);
  canvas.drawText(
    line,
    left + (LABEL.wide - said.measureText(line).width) / 2,
    top + LABEL.head - 2.6,
    filled(bookPaper.bars),
    said,
  );
}

/** The largest a drawn spine's title is, how small it may get to fit, and the author beside it. */
const SPINE = { most: 18, of: 0.52, least: 0.6, author: 0.68, margin: 18 };

/**
 * The title down the spine and the author at its foot, as printed ones run. A long title is set
 * smaller before it is cut. Paragraphs find one of the phone's fonts for a title in any script.
 */
function spineWords(
  canvas: SkCanvas,
  { title, author }: SkinSides,
  depth: number,
  ink: string,
) {
  const { width, height } = BOOK;
  const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';
  const line = (text: string, size: number, bold: boolean) => {
    const paragraph = Skia.ParagraphBuilder.Make({
      textAlign: TextAlign.Left,
      maxLines: 1,
      ellipsis: '…',
    })
      .pushStyle({
        color: Skia.Color(ink),
        fontFamilies: [serif],
        fontSize: size,
        ...(bold ? { fontStyle: { weight: FontWeight.SemiBold } } : {}),
      })
      .addText(text)
      .build();
    paragraph.layout(height * 4);
    return paragraph;
  };
  const { margin } = SPINE;
  const most = Math.min(depth * SPINE.of, SPINE.most);
  const by = line(author, most * SPINE.author, false);
  const byWide = Math.min(by.getMaxIntrinsicWidth(), height * 0.4);
  const room = height - margin * 2 - (author ? byWide + margin : 0);
  let size = most;
  let words = line(title, size, true);
  const wide = words.getMaxIntrinsicWidth();
  if (wide > room) {
    size = Math.max(most * SPINE.least, (most * room) / wide - 0.1);
    words = line(title, size, true);
  }
  words.layout(room);
  by.layout(byWide + 1);
  canvas.save();
  canvas.translate(width + depth / 2, 0);
  canvas.rotate(90, 0, 0);
  words.paint(canvas, margin, -words.getHeight() / 2);
  if (author)
    by.paint(canvas, height - margin - byWide, -by.getHeight() / 2);
  canvas.restore();
}

/** Pale card showing along the folds and edges, and creases down the spine and across corners. */
function rubWorn(canvas: SkCanvas, { depth, wear }: BookModel, seed: string) {
  const { width, height } = BOOK;
  const wide = 2 * width + depth;
  const fold = width + depth;
  const random = seeded(`${seed} wear`);
  const paint = filled(bookPaper.rubbed);
  const rub = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    strokes: number,
    spread: number,
  ) => {
    const long = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 0; i < strokes * wear; i++) {
      const t = random();
      const to = t + (1 + random() * 7) / long;
      const stray = () => (random() - 0.5) * spread;
      paint.setAlphaf(0.12 + random() * 0.5);
      paint.setStrokeWidth(0.3 + random() * 1.1);
      canvas.drawLine(
        x0 + (x1 - x0) * t + stray(),
        y0 + (y1 - y0) * t + stray(),
        x0 + (x1 - x0) * to + stray(),
        y0 + (y1 - y0) * to + stray(),
        paint,
      );
    }
  };
  const crease = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    alpha: number,
  ) => {
    const wave = unevenWave(random, 9);
    const long = Math.hypot(x1 - x0, y1 - y0);
    const nx = (y1 - y0) / long;
    const ny = -(x1 - x0) / long;
    paint.setAlphaf(alpha);
    paint.setStrokeWidth(0.9);
    const at = (d: number): [number, number] => [
      x0 + ((x1 - x0) * d) / long + nx * wave(d) * 0.9,
      y0 + ((y1 - y0) * d) / long + ny * wave(d) * 0.9,
    ];
    for (let d = 3; d <= long; d += 3)
      canvas.drawLine(...at(d - 3), ...at(d), paint);
  };
  for (const x of [width, fold]) rub(x, 0, x, height, 190, 2.6);
  for (const y of [1.5, height - 1.5]) {
    rub(0, y, wide, y, 170, 4);
    rub(width, y, fold, y, 60, 7);
  }
  for (const x of [1.5, wide - 1.5]) rub(x, 0, x, height, 110, 4);
  if (wear > 0.3) {
    crease(fold + 9, 0, fold + 11, height, 0.55 * wear);
    crease(width - 9, 0, width - 10, height, 0.5 * wear);
    const ridges = Math.max(2, Math.round(depth / 8));
    for (let i = 1; i < ridges; i++) {
      const x = width + (depth * i) / ridges;
      crease(x, 0, x + depth * 0.1, height, 0.45 * wear);
    }
  }
  if (wear > 0.7) {
    crease(wide - 30, height, wide, height - 38, 0.7);
    crease(wide - 13, 0, wide, 17, 0.6);
    crease(34, height, 0, height - 26, 0.6);
  }
}

/** Paper isn't one colour. */
function speckle(canvas: SkCanvas, wide: number, tall: number, seed: string) {
  const random = seeded(`${seed} paper`);
  for (let i = 0; i < 260; i++) {
    const size = 0.4 + random() * 1.4;
    canvas.drawRect(
      Skia.XYWHRect(random() * wide, random() * tall, size * 2, size),
      filled(bookPaper.age, 0.05 + random() * 0.08),
    );
  }
}
