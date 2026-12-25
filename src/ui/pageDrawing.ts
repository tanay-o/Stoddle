// SPDX-License-Identifier: AGPL-3.0-or-later
/** Painting what a reader drew on a page (1.2), the same on the page being drawn on and in the book. */
import {
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
} from '@shopify/react-native-skia';
import type { SkCanvas, SkPaint } from '@shopify/react-native-skia';

import { MARKER_COVERS, STROKE_WIDE, strokePath } from '../domain/drawing';
import type { Ink, Stroke } from '../domain/drawing';
import { highlighters, pens } from './theme';

export const inkColour = (ink: Ink): string =>
  ink.tool === 'pen' ? pens[ink.colour] : highlighters[ink.colour];

export function inkPaint(ink: Ink): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  paint.setStrokeWidth(STROKE_WIDE[ink.tool]);
  paint.setColor(Skia.Color(inkColour(ink)));
  if (ink.tool === 'highlighter') paint.setAlphaf(MARKER_COVERS);
  return paint;
}

/** One stroke, on a canvas in the page's points. */
export function drawStroke(
  canvas: SkCanvas,
  points: readonly number[],
  paint: SkPaint,
) {
  'worklet';
  const path = Skia.Path.MakeFromSVGString(strokePath(points));
  if (path) canvas.drawPath(path, paint);
}

export function drawDrawing(canvas: SkCanvas, strokes: readonly Stroke[]) {
  for (const stroke of strokes)
    drawStroke(canvas, stroke.points, inkPaint(stroke));
}
