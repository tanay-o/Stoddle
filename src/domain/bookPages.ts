// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pages a reader adds to their own copy of a book (1.2, F24): a scanned page as text, the photo
 * of one, or a blank page to write on. Each can have highlights, and notes, tabs and strips stuck
 * on it. They stay on this phone, unless the reader sends some with a book they lend or give back.
 */
import { LEAF } from './book3d';
import { readDrawing } from './drawing';
import type { Stroke } from './drawing';
import { NOTE_SHAPES, STATIONERY_COLOURS } from './stationery';
import type { ColourId, NoteShape, Stationery } from './stationery';
import { NOTE_ROOM, movedTo, written } from './stuck';
import type { Side, Stuck, StuckNote } from './stuck';

export const PAGE_KINDS = ['printed', 'written', 'photo'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

/** Highlighter colours, by the names they are saved with. */
export const HIGHLIGHTERS = ['yellow', 'pink', 'blue', 'green'] as const;
export type Highlighter = (typeof HIGHLIGHTERS)[number];

/** A highlight: from the letter at `start` up to the one at `end`, in UTF-16 units. */
export interface TextMark {
  start: number;
  end: number;
  colour: Highlighter;
}

export interface OwnPage {
  id: string;
  bookId: string;
  /**
   * The book's page it belongs to, or its front or back (`pagePlace`). Every page has a place (user's
   * decisions, 2026-12-23 and 27); a draft's is only where it would go, until the reader says.
   */
  page: number;
  kind: PageKind;
  /** Empty on a photo. */
  text: string;
  marks: TextMark[];
  stuck: Stuck[];
  /** What is drawn on it, the first stroke lowest. */
  drawing: Stroke[];
  /** Only for a photo: a `data:` URI. */
  photo: string | null;
  /** The friend who left it when they gave the book back (1.2); it can't be edited. */
  leftBy?: { name: string; loanId: string };
  /** Still being written (1.2): it is never lent or given back until it is put in the book. */
  draft?: true;
  createdAt: number;
  updatedAt: number;
}

/** More than the longest printed page, and little enough to lay out while the book opens. */
export const LONGEST_TEXT = 8000;
/** The most kept of a page's photo: enough to read small print. */
export const PAGE_PHOTO = { width: 1100, height: 1600 } as const;

/** Whether a page can have this number. A book whose length isn't known takes any. */
export const pageFits = (page: number, totalPages: number): boolean =>
  Number.isInteger(page) && page > 0 && (totalPages <= 0 || page <= totalPages);

/** In the order of the book, then as they were added. */
export const inBookOrder = (pages: readonly OwnPage[]): OwnPage[] =>
  [...pages].sort(
    (a, b) =>
      a.page - b.page || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1),
  );

const clamp = (low: number, high: number, n: number) =>
  Math.max(low, Math.min(high, n));

const listIn = (value: unknown): unknown[] => {
  if (typeof value !== 'string') return Array.isArray(value) ? value : [];
  try {
    const read: unknown = JSON.parse(value);
    return Array.isArray(read) ? read : [];
  } catch {
    return [];
  }
};
const fields = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};

/** Highlights as they were saved, without any this version can't draw on this text. */
export function readMarks(value: unknown, text: string): TextMark[] {
  return listIn(value).flatMap(one => {
    const { start, end, colour } = fields(one);
    if (!Number.isInteger(start) || !Number.isInteger(end)) return [];
    const known = HIGHLIGHTERS.find(name => name === colour);
    const from = clamp(0, text.length, Number(start));
    const to = clamp(0, text.length, Number(end));
    return known && to > from ? [{ start: from, end: to, colour: known }] : [];
  });
}

function readItem(value: unknown): Stationery | null {
  const { kind, colour, shape } = fields(value);
  if (!STATIONERY_COLOURS.some(c => c.id === colour)) return null;
  const id = colour as ColourId;
  if (kind === 'tab' || kind === 'strip') return { kind, colour: id };
  return kind === 'note' &&
    typeof shape === 'string' &&
    Object.hasOwn(NOTE_SHAPES, shape)
    ? { kind, colour: id, shape: shape as NoteShape }
    : null;
}

const SIDES: readonly Side[] = ['right', 'top', 'bottom'];

/** What is stuck on a page as it was saved, each put back where it may be. */
export function readStuck(value: unknown): Stuck[] {
  return listIn(value).flatMap((one): Stuck[] => {
    const { id, item: saved, x, y, side, at, text, drawing } = fields(one);
    const item = readItem(saved);
    if (!item || typeof id !== 'string') return [];
    if (item.kind === 'note') {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
      const note = movedTo({ id, item, x: 0, y: 0 }, Number(x), Number(y));
      return [
        written(note as StuckNote, {
          text: typeof text === 'string' ? text : '',
          drawing: readDrawing(drawing, NOTE_ROOM),
        }),
      ];
    }
    const edge = SIDES.find(s => s === side);
    return edge && Number.isFinite(at)
      ? [{ id, item, side: edge, at: clamp(0, 1, Number(at)) }]
      : [];
  });
}

/** Where a photo lies on a page: as large as fits, in the middle, with a little paper round it. */
export function photoPlace(
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } {
  const edge = 5;
  const scale = Math.min(
    (LEAF.width - edge * 2) / Math.max(1, width),
    (LEAF.height - edge * 2) / Math.max(1, height),
  );
  const wide = width * scale;
  const tall = height * scale;
  return {
    x: (LEAF.width - wide) / 2,
    y: (LEAF.height - tall) / 2,
    width: wide,
    height: tall,
  };
}
