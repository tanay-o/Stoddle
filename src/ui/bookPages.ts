// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pages inside your copy (1.2, F27), painted in memory: old paper cut unevenly, with what is
 * written on it. Its words are laid out by Skia's paragraphs, which find a font for every script.
 */
import {
  BlendMode,
  ClipOp,
  FontSlant,
  FontWeight,
  PaintStyle,
  Skia,
  TextAlign,
  TileMode,
} from '@shopify/react-native-skia';
import type {
  SkCanvas,
  SkImage,
  SkParagraph,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import { LEAF, seeded, wornOutline } from '../domain/book3d';
import type { CopyPage } from '../domain/copyPages';
import { painted } from './painted';
import { bookPaper } from './theme';

/** Pixels to a point: the open book is drawn larger than the closed one. */
export const PAGE_SCALE = 3.5;
export const BACK_SCALE = 1.5;
/** Every page is cut a little unevenly, whatever the cover's condition. */
const CUT = 0.4;
export const MARGIN = 22;
/** The words start here and end above the page number. */
export const TOP = 54;
export const FOOT = 34;
const FAMILY = Platform.OS === 'ios' ? 'Georgia' : 'serif';

interface Style {
  size: number;
  colour?: string;
  italic?: boolean;
  bold?: boolean;
  centred?: boolean;
}

function laid(
  text: string,
  { size, colour = bookPaper.darkInk, italic, bold, centred }: Style,
  wide: number,
): SkParagraph {
  const paragraph = Skia.ParagraphBuilder.Make({
    textAlign: centred ? TextAlign.Center : TextAlign.Start,
  })
    .pushStyle({
      color: Skia.Color(colour),
      fontFamilies: [FAMILY],
      fontSize: size,
      heightMultiplier: 1.3,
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

/** The blank back of every page. */
export const paintBack = (seed: string): SkImage =>
  painted(LEAF.width, LEAF.height, BACK_SCALE, canvas =>
    paper(canvas, `${seed} back`),
  );

/** The paper of the page being edited, `scale` pixels to a point: the same as it has in the book. */
export const paintPaper = (key: string, seed: string, scale: number): SkImage =>
  painted(LEAF.width, LEAF.height, scale, canvas =>
    paper(canvas, `${seed} ${key}`),
  );

/** A page with what is on it. */
export function paintPage(page: CopyPage, seed: string): SkImage {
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
      const words = page.text || 'Add a note on your copy’s page.';
      fitted(
        words,
        [17, 15, 13, 11.5],
        {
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
        `“${page.text}”`,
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
