// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the book scanner has seen and what to say about it (1.1, F12). The camera hands over what
 * each frame showed; `see` adds it up, and `lookingHint` says what stands in the way. `mistFor`
 * gives the dial's mist its colour, always along with words in the box under the camera.
 */
import { pickIsbn } from './isbn';
import type { MistTone } from './syncHealth';

/** What one frame showed. Sharpness and brightness are null where the phone can't tell. */
export interface SeenFrame {
  codes: string[];
  sharpness: number | null;
  /** 0 (black) to 1 (white). */
  brightness: number | null;
}

/** Below this a frame is too blurred for a barcode's bars (the variance of its Laplacian). */
export const BLURRED_BELOW = 25;
/** Below this a frame is too dark to read. */
export const DARK_BELOW = 0.15;
/** A frame blurred or dark for a moment, while the phone moves, says nothing. */
export const BLUR_FOR_MS = 1200;
/** A barcode that isn't a book's is named once it has been alone in view this long. */
export const OTHER_FOR_MS = 1500;
/** A barcode not read again for this long has left the view. Some phones only report codes. */
const OTHER_GONE_MS = 700;
/** With nothing read after this, the scanner says so. */
export const STUCK_AFTER_MS = 4000;

export interface Sight {
  /** When it began looking. */
  from: number;
  /** The ISBN, once two reads in a row agree. */
  isbn: string | null;
  /** The ISBN of the last read. */
  last: string | null;
  blurredFrom: number | null;
  darkFrom: number | null;
  /** Since when only barcodes that aren't books' have been read. */
  otherFrom: number | null;
  /** When one was last read. */
  otherAt: number | null;
}

export function startLooking(now: number): Sight {
  return {
    from: now,
    isbn: null,
    last: null,
    blurredFrom: null,
    darkFrom: null,
    otherFrom: null,
    otherAt: null,
  };
}

/** The sight after one more frame. */
export function see(sight: Sight, frame: SeenFrame, now: number): Sight {
  const isbn = pickIsbn(frame.codes);
  const dark = frame.brightness !== null && frame.brightness < DARK_BELOW;
  const blurred =
    !dark && frame.sharpness !== null && frame.sharpness < BLURRED_BELOW;
  const other = isbn === null && frame.codes.length > 0;
  const still =
    isbn === null &&
    sight.otherAt !== null &&
    now - sight.otherAt <= OTHER_GONE_MS;
  return {
    ...sight,
    isbn: isbn !== null && isbn === sight.last ? isbn : sight.isbn,
    last: isbn ?? sight.last,
    darkFrom: dark ? sight.darkFrom ?? now : null,
    blurredFrom: blurred ? sight.blurredFrom ?? now : null,
    otherFrom: still ? sight.otherFrom : other ? now : null,
    otherAt: other ? now : still ? sight.otherAt : null,
  };
}

export type LookingHint = 'looking' | 'blurry' | 'dark' | 'stuck' | 'notBook';

/** What stands in the way of reading the barcode, the most useful first. */
export function lookingHint(sight: Sight, now: number): LookingHint {
  const lasted = (from: number | null, ms: number) =>
    from !== null && now - from >= ms;
  if (
    lasted(sight.otherFrom, OTHER_FOR_MS) &&
    !lasted(sight.otherAt, OTHER_GONE_MS)
  )
    return 'notBook';
  if (lasted(sight.darkFrom, BLUR_FOR_MS)) return 'dark';
  if (lasted(sight.blurredFrom, BLUR_FOR_MS)) return 'blurry';
  return lasted(sight.from, STUCK_AFTER_MS) ? 'stuck' : 'looking';
}

/** Where a scan is: looking, read, asking Open Library, or stopped by a problem. */
export type ScanStage = LookingHint | 'read' | 'finding' | 'failed';

export function mistFor(stage: ScanStage): MistTone {
  switch (stage) {
    case 'looking':
      return 'normal';
    case 'blurry':
    case 'dark':
    case 'stuck':
      return 'struggle';
    case 'read':
      return 'recovered';
    case 'finding':
      return 'seeking';
    case 'notBook':
    case 'failed':
      return 'alarm';
  }
}
