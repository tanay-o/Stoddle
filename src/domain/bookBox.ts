// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How large a book's cover is drawn (2026-12-31): in its own shape, with no edge cut off, and on
 * shelves and book pages also smaller or larger than an ordinary paperback, by half as much as it
 * really is (user's choice). The size is the library's; without one a book is as tall as an
 * ordinary paperback, in its picture's shape.
 */
import type { PrintedSize } from './editionFacts';

export interface Box {
  width: number;
  height: number;
}

export interface CoverShape {
  /** Its height as drawn, next to an ordinary paperback's: 1 is the same. */
  tall: number;
  /** Its width for its height; null for the usual shape of the place it is in. */
  wide: number | null;
}

/** An ordinary paperback, in centimetres. */
export const PAPERBACK_CM = 19.8;
/** Books this much smaller or larger look no smaller or larger still. */
const SMALLEST = 0.8;
const LARGEST = 1.35;
/** How much of the real difference shows. */
const SHOWN = 0.5;
/** Past these a picture isn't one of a front cover. */
const NARROWEST = 0.45;
const BROADEST = 1.8;
/** A picture and a catalogue further apart than this: the picture is right. */
const AGREE = 0.12;
/** A cover is at most this much wider than its place is tall: a broad one is drawn lower. */
const WIDEST = 1.25;

const believable = (wide: number) =>
  Number.isFinite(wide) && wide >= NARROWEST && wide <= BROADEST;

export function coverShape(
  printed: PrintedSize | null | undefined,
  /** The width of its picture for its height (`pictureShape`); null without a picture. */
  picture: number | null,
): CoverShape {
  const seen = picture !== null && believable(picture) ? picture : null;
  if (!printed) return { tall: 1, wide: seen };
  let { height, width } = printed;
  // A size's longest side is taken as its height (`parseSize`), which a landscape book's isn't.
  if (seen !== null && seen > 1 && width !== null)
    [height, width] = [Math.min(height, width), Math.max(height, width)];
  const real = Math.max(SMALLEST, Math.min(LARGEST, height / PAPERBACK_CM));
  const said =
    width !== null && believable(width / height) ? width / height : null;
  const wide =
    said !== null && (seen === null || Math.abs(said / seen - 1) <= AGREE)
      ? said
      : seen;
  return { tall: 1 + (real - 1) * SHOWN, wide };
}

const whole = (width: number, height: number): Box => ({
  width: Math.round(width),
  height: Math.round(height),
});

/** Its real size where an ordinary book is `usual`, at most `widest` points wide. */
export function realBox(
  usual: Box,
  { tall, wide }: CoverShape,
  widest = usual.height * WIDEST,
): Box {
  const height = usual.height * tall;
  const width = height * (wide ?? usual.width / usual.height);
  const by = Math.min(1, widest / width);
  return whole(width * by, height * by);
}

/** Whole inside `room`, whatever its size: in lists and menus, where titles stay in line. */
export function fitBox(room: Box, { wide }: CoverShape): Box {
  if (wide === null) return { width: room.width, height: room.height };
  const width = Math.min(room.width, room.height * wide);
  return whole(width, width / wide);
}

/** The shape of the 3D book: its width and thickness for each part of its height; 0 where not known. */
export interface BookShape {
  wide: number;
  thick: number;
}
export const NO_SHAPE: BookShape = { wide: 0, thick: 0 };
/** A thickness past this is taken for a mistake in the catalogue. */
const THICKEST = 0.4;

/** The 3D book in the shape of its flat cover, so nothing changes as one takes the other's place. */
export function bookShape(
  printed: PrintedSize | null | undefined,
  picture: number | null,
): BookShape {
  const thick = printed ? (printed.thickness ?? 0) / printed.height : 0;
  return {
    wide: coverShape(printed, picture).wide ?? 0,
    thick: thick <= THICKEST ? thick : 0,
  };
}
