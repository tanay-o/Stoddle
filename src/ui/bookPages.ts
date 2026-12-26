// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pages inside your copy (1.2, F27), painted in memory: old paper cut unevenly, with what is
 * written on it. Its words are laid out by Skia's paragraphs, which find a font for every script.
 * A page of the reader's own (F24) can have things stuck on it that reach past its edge.
 */
import {
  BlendMode,
  ClipOp,
  FontSlant,
  FontWeight,
  PaintStyle,
  Skia,
  FilterMode,
  MipmapMode,
  TextAlign,
  TileMode,
} from '@shopify/react-native-skia';
import type {
  SkCanvas,
  SkImage,
  SkParagraph,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import { printedOn } from '../domain/pagePlace';
import { inQuotes } from '../domain/quotes';
import { LEAF, seeded, wornOutline } from '../domain/book3d';
import { photoPlace } from '../domain/bookPages';
import { PICK_WORDS } from '../domain/pickPage';
import type { OwnPage } from '../domain/bookPages';
import type { CopyPage } from '../domain/copyPages';
import { NOTE_ROOM, STUCK_SIZE, lies } from '../domain/stuck';
import { NOTE_WORDS } from '../domain/stationery';
import type { NoteShape } from '../domain/stationery';
import type { Stuck, StuckNote } from '../domain/stuck';
import { pageTypefaces } from './pageTypefaces';
import { clipToNote, drawDrawing } from './pageDrawing';
import { decoded, painted } from './painted';
import { drawStationery } from './stationeryScene';
import { stationeryLook } from './stationerySkin';
import { bookPaper, highlighters, pageFonts } from './theme';

/** Pixels to a point: the open book is drawn larger than the closed one. */
export const PAGE_SCALE = 3.5;
export const BACK_SCALE = 1.5;
/** Every page is cut a little unevenly, whatever the cover's condition. */
const CUT = 0.4;
export const MARGIN = 22;
/** The words start here and end above the page number. */
export const TOP = 54;
export const FOOT = 34;
/** A page of the reader's own has no heading, so its words start higher. */
export const OWN = { margin: 17, top: 24 } as const;
/** The height of its lines, for the size of its letters. */
export const OWN_LINE = 1.36;
/** From a few words to a whole printed page. */
const OWN_SIZES = [17, 15, 13, 11.5, 10, 9, 8, 7, 6.2, 5.5, 5, 4.5] as const;
/** How far what is stuck on a page may reach past its paper. */
const PAST = 21;
/** Until the pages' own fonts are read. */
const FAMILY = Platform.OS === 'ios' ? 'Georgia' : 'serif';

interface Style {
  size: number;
  colour?: string;
  italic?: boolean;
  bold?: boolean;
  centred?: boolean;
  hand?: keyof typeof pageFonts;
  line?: number;
}

function laid(
  text: string,
  {
    size,
    colour = bookPaper.darkInk,
    italic,
    bold,
    centred,
    hand = 'printed',
    line = 1.3,
  }: Style,
  wide: number,
): SkParagraph {
  const fonts = pageTypefaces();
  const { family, hindi } = pageFonts[hand];
  const paragraph = Skia.ParagraphBuilder.Make(
    { textAlign: centred ? TextAlign.Center : TextAlign.Start },
    fonts ?? undefined,
  )
    .pushStyle({
      color: Skia.Color(colour),
      fontFamilies: fonts ? [family, hindi, FAMILY] : [FAMILY],
      fontSize: size,
      heightMultiplier: line,
      fontStyle: {
        weight: bold ? FontWeight.SemiBold : FontWeight.Normal,
        slant: italic ? FontSlant.Italic : FontSlant.Upright,
      },
    })
    .addText(text)
    .build();
  paragraph.layout(wide);
  return paragraph;
}

/** The words at the largest of `sizes` that fits the room, or the smallest. */
function fitted(
  text: string,
  sizes: readonly number[],
  style: Omit<Style, 'size'>,
  wide: number,
  tall: number,
): SkParagraph {
  let words = laid(text, { ...style, size: sizes[0] }, wide);
  for (const size of sizes.slice(1)) {
    if (words.getHeight() <= tall) break;
    words = laid(text, { ...style, size }, wide);
  }
  return words;
}

/** Old paper: speckled, browner toward its edges, and shaded where it meets the spine. */
function paper(canvas: SkCanvas, seed: string) {
  const { width, height } = LEAF;
  const outline = Skia.Path.MakeFromSVGString(
    wornOutline(width, height, CUT, seed),
  );
  if (outline) canvas.clipPath(outline, ClipOp.Intersect, true);
  canvas.drawColor(Skia.Color(bookPaper.page), BlendMode.Src);
  const random = seeded(`${seed} paper`);
  const fleck = Skia.Paint();
  fleck.setColor(Skia.Color(bookPaper.age));
  for (let i = 0; i < 200; i++) {
    const size = 0.4 + random() * 1.4;
    fleck.setAlphaf(0.05 + random() * 0.08);
    canvas.drawRect(
      Skia.XYWHRect(random() * width, random() * height, size * 2, size),
      fleck,
    );
  }
  const all = Skia.XYWHRect(0, 0, width, height);
  const fade = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    alpha: number,
  ) => {
    const from = Skia.Color(bookPaper.age);
    const to = Float32Array.of(from[0], from[1], from[2], 0);
    const paint = Skia.Paint();
    paint.setShader(
      Skia.Shader.MakeLinearGradient(
        { x: x0, y: y0 },
        { x: x1, y: y1 },
        [from, to],
        null,
        TileMode.Clamp,
      ),
    );
    paint.setAlphaf(alpha);
    canvas.drawRect(all, paint);
  };
  fade(width, 0, width - 34, 0, 0.19);
  fade(0, 0, 0, 26, 0.19);
  fade(0, height, 0, height - 34, 0.19);
  fade(0, 0, 26, 0, 0.5);
}

/** How far a page's pictures go past its paper: not at all unless something sticks out. */
export const pastOf = (page: CopyPage): number =>
  page.own?.stuck.length ? PAST : 0;

/** The letters on a sticky note, from a word or two to a full one, in `NOTE_ROOM`'s points. */
const NOTE_SIZES = [
  30, 26, 23, 20, 17.5, 15, 13, 11.5, 10, 9, 8, 7, 6, 5, 4,
] as const;
export const NOTE_LINE = 1.1;

/** Where words go on a note of this shape, in `NOTE_ROOM`'s points. */
export function noteWords(shape: NoteShape) {
  const [left, top, right, bottom] = NOTE_WORDS[shape];
  return {
    x: left * NOTE_ROOM.width,
    y: top * NOTE_ROOM.height,
    width: (right - left) * NOTE_ROOM.width,
    height: (bottom - top) * NOTE_ROOM.height,
  };
}

const noteStyle = {
  hand: 'written',
  colour: bookPaper.pen,
  line: NOTE_LINE,
} as const;

/** The largest letters a note's words fit it in, with no word broken if that can be helped. */
export function noteWordSize(text: string, shape: NoteShape): number {
  const { width, height } = noteWords(shape);
  return (
    NOTE_SIZES.find(size => {
      const words = laid(text, { ...noteStyle, size }, width);
      return (
        words.getHeight() <= height && words.getMinIntrinsicWidth() <= width
      );
    }) ?? NOTE_SIZES[NOTE_SIZES.length - 1]
  );
}

/** What is on a note, never past its outline. The canvas is in `NOTE_ROOM`'s points. */
export function drawNoteWriting(
  canvas: SkCanvas,
  { item, text, drawing }: Pick<StuckNote, 'item' | 'text' | 'drawing'>,
) {
  if (!text && !drawing) return;
  canvas.save();
  clipToNote(canvas, item.shape);
  if (text) {
    const { x, y, width } = noteWords(item.shape);
    const size = noteWordSize(text, item.shape);
    laid(text, { ...noteStyle, size }, width).paint(canvas, x, y);
  }
  drawDrawing(canvas, drawing ?? []);
  canvas.restore();
}

function drawStuck(canvas: SkCanvas, stuck: readonly Stuck[]) {
  for (const one of stuck) {
    const { x, y, roll } = lies(one);
    const look = stationeryLook(one.item);
    canvas.save();
    canvas.translate(x, y);
    canvas.rotate(roll, 0, 0);
    drawStationery(canvas, look, {
      x: 0,
      y: 0,
      scale: STUCK_SIZE[one.item.kind].width / look.piece.width,
    });
    if ('x' in one) {
      const { width, height } = STUCK_SIZE.note;
      canvas.translate(-width / 2, -height / 2);
      canvas.scale(width / NOTE_ROOM.width, height / NOTE_ROOM.height);
      drawNoteWriting(canvas, one);
    }
    canvas.restore();
  }
}

/** The blank back of a page, with what sticks out past its edge seen from behind. */
export function paintBack(seed: string, page?: CopyPage): SkImage {
  const past = page ? pastOf(page) : 0;
  return painted(
    LEAF.width + past,
    LEAF.height + past * 2,
    BACK_SCALE,
    canvas => {
      canvas.translate(0, past);
      // The paper goes over all of it that is on the page.
      drawStuck(canvas, page?.own?.stuck ?? []);
      paper(canvas, `${seed} back`);
    },
  );
}

/** The paper of the page being edited, `scale` pixels to a point: the same as it has in the book. */
export const paintPaper = (key: string, seed: string, scale: number): SkImage =>
  painted(LEAF.width, LEAF.height, scale, canvas =>
    paper(canvas, `${seed} ${key}`),
  );

const ownStyle = (kind: OwnPage['kind']): Omit<Style, 'size'> => ({
  hand: kind === 'written' ? 'written' : 'printed',
  colour: kind === 'written' ? bookPaper.pen : bookPaper.darkInk,
  line: OWN_LINE,
});
const OWN_WIDE = LEAF.width - OWN.margin * 2;
const OWN_TALL = LEAF.height - OWN.top - FOOT;

/** The largest letters its words fit the page in. */
export function ownWordSize({ text, kind }: OwnPage): number {
  const style = ownStyle(kind);
  return (
    OWN_SIZES.find(
      size => laid(text, { ...style, size }, OWN_WIDE).getHeight() <= OWN_TALL,
    ) ?? OWN_SIZES[OWN_SIZES.length - 1]
  );
}

function paintOwn(canvas: SkCanvas, page: OwnPage) {
  if (page.kind === 'photo') {
    const photo = decoded(page.photo);
    if (!photo) return;
    const [wide, tall] = [photo.width(), photo.height()];
    const at = photoPlace(wide, tall);
    canvas.drawImageRectOptions(
      photo,
      Skia.XYWHRect(0, 0, wide, tall),
      Skia.XYWHRect(at.x, at.y, at.width, at.height),
      FilterMode.Linear,
      MipmapMode.Linear,
    );
    photo.dispose();
    return;
  }
  const words = laid(
    page.text,
    { ...ownStyle(page.kind), size: ownWordSize(page) },
    OWN_WIDE,
  );
  canvas.save();
  canvas.clipRect(
    Skia.XYWHRect(0, 0, LEAF.width, OWN.top + OWN_TALL + 4),
    ClipOp.Intersect,
    true,
  );
  canvas.translate(OWN.margin, OWN.top);
  for (const { start, end, colour } of page.marks) {
    const marker = Skia.Paint();
    marker.setAntiAlias(true);
    marker.setColor(Skia.Color(highlighters[colour]));
    // Over the letters rather than the whole line, as a marker goes.
    for (const { x, y, width, height } of words.getRectsForRange(start, end))
      canvas.drawRect(
        Skia.XYWHRect(x - 0.6, y + height * 0.16, width + 1.2, height * 0.74),
        marker,
      );
  }
  words.paint(canvas, 0, 0);
  canvas.restore();
}

/** A Stoddle pick's line, with where it is in the book under it (1.2). */
function paintPick(canvas: SkCanvas, page: CopyPage) {
  const { x, top, wide, tall, sizes, line } = PICK_WORDS;
  const words = fitted(page.text, sizes, { italic: true, line }, wide, tall);
  words.paint(canvas, x, top);
  laid(page.sub, { size: 11, colour: bookPaper.smallInk }, wide).paint(
    canvas,
    x,
    top + words.getHeight() + 8,
  );
}

/** A page with what is on it, `pastOf` it wider and taller at the free edges. */
export function paintPage(page: CopyPage, seed: string): SkImage {
  const { own } = page;
  if (own) {
    const past = pastOf(page);
    return painted(
      LEAF.width + past,
      LEAF.height + past * 2,
      PAGE_SCALE,
      canvas => {
        canvas.translate(0, past);
        canvas.save();
        paper(canvas, `${seed} ${page.key}`);
        const number = printedOn(own);
        if (number !== null && own.kind !== 'photo' && page.kind !== 'pick')
          laid(
            String(number),
            { colour: bookPaper.smallInk, size: 13, centred: true },
            LEAF.width,
          ).paint(canvas, 0, LEAF.height - 28);
        if (page.kind === 'pick') paintPick(canvas, page);
        else paintOwn(canvas, own);
        // On the paper only: a pen stops at its edge.
        canvas.clipRect(
          Skia.XYWHRect(0, 0, LEAF.width, LEAF.height),
          ClipOp.Intersect,
          true,
        );
        drawDrawing(canvas, own.drawing);
        canvas.restore();
        drawStuck(canvas, own.stuck);
      },
    );
  }
  const { width, height } = LEAF;
  const wide = width - MARGIN * 2;
  const tall = height - TOP - FOOT;
  const small = { colour: bookPaper.smallInk };
  return painted(width, height, PAGE_SCALE, canvas => {
    paper(canvas, `${seed} ${page.key}`);
    if (page.heading)
      laid(page.heading, { ...small, size: 11.5, bold: true }, wide).paint(
        canvas,
        MARGIN,
        18,
      );
    if (page.page !== null)
      laid(
        String(page.page),
        { ...small, size: 13, centred: true },
        width,
      ).paint(canvas, 0, height - 28);

    if (page.kind === 'from') {
      canvas.save();
      canvas.translate(MARGIN + 2, TOP);
      canvas.rotate(-1.7, 0, 0);
      const words = page.text || "Add a note on your copy's page.";
      fitted(
        words,
        [17, 15, 13, 11.5],
        {
          hand: 'written',
          italic: true,
          colour: page.text ? bookPaper.pen : bookPaper.smallInk,
        },
        wide,
        tall - 20,
      ).paint(canvas, 0, 0);
      canvas.restore();
      if (page.condition) {
        laid('Condition', { ...small, size: 12 }, wide).paint(
          canvas,
          MARGIN,
          height - 56,
        );
        laid(page.condition, { size: 13, bold: true }, wide).paint(
          canvas,
          MARGIN,
          height - 40,
        );
      }
    } else if (page.kind === 'quote') {
      const words = fitted(
        inQuotes(page.text),
        [22, 19, 16, 13.5, 11.5],
        { italic: true },
        wide,
        tall,
      );
      // A marker along its first line, drawn by hand: a little too long and not quite level.
      const line = words.getLineMetrics()[0];
      if (line) {
        const marker = Skia.Paint();
        marker.setAntiAlias(true);
        marker.setColor(Skia.Color(bookPaper.marker));
        canvas.save();
        canvas.translate(MARGIN - 3, TOP);
        canvas.rotate(-0.8, 0, 0);
        canvas.drawRect(
          Skia.XYWHRect(
            0,
            line.height * 0.24,
            Math.min(wide, line.width) + 6,
            line.height * 0.72,
          ),
          marker,
        );
        canvas.restore();
      }
      words.paint(canvas, MARGIN, TOP);
    } else if (page.kind === 'word') {
      const word = fitted(
        page.word ?? '',
        [25, 20, 16],
        { bold: true },
        wide,
        36,
      );
      word.paint(canvas, MARGIN, TOP);
      const under = TOP + word.getHeight() + 1;
      const long = Math.min(wide, word.getLongestLine());
      const pen = Skia.Paint();
      pen.setAntiAlias(true);
      pen.setStyle(PaintStyle.Stroke);
      pen.setStrokeWidth(1.5);
      pen.setColor(Skia.Color(bookPaper.pen));
      const stroke = Skia.Path.MakeFromSVGString(
        `M${MARGIN} ${under}C${MARGIN + long * 0.3} ${under + 4} ${
          MARGIN + long * 0.65
        } ${under - 3} ${MARGIN + long} ${under + 2}`,
      );
      if (stroke) canvas.drawPath(stroke, pen);
      if (page.text)
        fitted(
          page.text,
          [15, 13, 11.5],
          {},
          wide,
          height - FOOT - under - 14,
        ).paint(canvas, MARGIN, under + 14);
    } else if (page.kind === 'empty')
      laid(page.text, { ...small, size: 15, italic: true }, wide).paint(
        canvas,
        MARGIN,
        height / 2 - 24,
      );
    else
      fitted(page.text, [17, 15, 13, 11.5], {}, wide, tall).paint(
        canvas,
        MARGIN,
        TOP,
      );
  });
}
