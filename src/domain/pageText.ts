// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a scanned page says (1.1, F12): its page number, the lines chosen for a quote, and the
 * words on it. Works on the text the phone read (`native/pageText.ts`); the photo is gone by then.
 * Everything here is a suggestion the reader confirms.
 */
import type { Loan } from './loans';

/** One line of text, with its place in the photo as parts of its width and height (0 to 1). */
export interface PageLine {
  text: string;
  /** The left edge. */
  x: number;
  /** The top edge. */
  y: number;
  width: number;
  height: number;
  /** How sure the reader is, 0 to 1. */
  confidence: number;
}

/** Lines read with less than this say nothing reliable. */
const SURE = 0.5;
/** Page numbers are printed this close to the top or bottom of the photo. */
const EDGE = 0.2;
/** With this many lines, the first and last of them are the page's edges, however it was framed. */
const FULL_PAGE = 8;
/** A running head is short; a line of the book's own text is longer. */
const HEAD_WORDS = 6;
/** Fewer letters than this is not a page. */
const FEWEST_LETTERS = 12;

const YEARS = { from: 1500, to: 2099 };
const DIGITS = '(\\d{1,4}|[०-९]{1,4})';
const ALONE = new RegExp(
  `^[^\\p{L}\\p{N}]*(?:(?:page|p|पृष्ठ|पृ)[^\\p{L}\\p{N}]*)?${DIGITS}[^\\p{L}\\p{N}]*$`,
  'iu',
);
const AT_START = new RegExp(`^${DIGITS}[^\\p{L}\\p{N}]+(?=\\p{L})`, 'u');
const AT_END = new RegExp(`[\\p{L}\\p{M}][^\\p{L}\\p{N}]+${DIGITS}$`, 'u');
/** A number after one of these counts chapters or parts, not pages. */
const PARTS =
  /(^|[^\p{L}])(chapter|part|book|section|volume|vol|no|अध्याय|भाग|खंड|खण्ड)(?![\p{L}\p{M}])/iu;

/** Latin or Devanagari digits as a number; null for anything else, and for nought. */
export function parseDigits(text: string): number | null {
  if (!/^(\d+|[०-९]+)$/.test(text)) return null;
  const latin = text.replace(/[०-९]/g, d =>
    String(d.charCodeAt(0) - '०'.charCodeAt(0)),
  );
  return Number(latin) || null;
}

/** Parts of one printed line are closer together than this many line heights. */
const GAP = 2;

/**
 * The lines from the top of the page down. A printed line the reader split into parts is put back
 * together, so a tap takes all of it; a page number far from its running head stays apart.
 */
export function inReadingOrder(lines: PageLine[]): PageLine[] {
  const middle = (l: PageLine) => l.y + l.height / 2;
  const rows: PageLine[][] = [];
  const read = lines.filter(l => l.text.trim() !== '');
  for (const line of read.sort((a, b) => middle(a) - middle(b))) {
    const row = rows[rows.length - 1];
    const last = row?.[row.length - 1];
    if (
      row &&
      last &&
      Math.abs(middle(line) - middle(last)) <
        Math.min(line.height, last.height) / 2
    )
      row.push(line);
    else rows.push([line]);
  }
  return rows.flatMap(row => {
    const whole: PageLine[] = [];
    for (const part of row.sort((a, b) => a.x - b.x)) {
      const before = whole[whole.length - 1];
      if (!before || part.x - (before.x + before.width) > GAP * part.height) {
        whole.push({ ...part, text: part.text.trim() });
        continue;
      }
      const y = Math.min(before.y, part.y);
      whole[whole.length - 1] = {
        text: `${before.text} ${part.text.trim()}`,
        x: before.x,
        y,
        width:
          Math.max(before.x + before.width, part.x + part.width) - before.x,
        height: Math.max(before.y + before.height, part.y + part.height) - y,
        confidence: Math.min(before.confidence, part.confidence),
      };
    }
    return whole;
  });
}

/** The lines where a page number is printed: near the photo's edges, or the page's own. */
function edgeLines(lines: PageLine[]): PageLine[] {
  const middle = (l: PageLine) => l.y + l.height / 2;
  const sorted = [...lines].sort((a, b) => middle(a) - middle(b));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return lines.filter(
    l =>
      middle(l) < EDGE ||
      middle(l) > 1 - EDGE ||
      (lines.length >= FULL_PAGE && (l === first || l === last)),
  );
}

/**
 * The page's number, from the top or bottom of the page: a number alone first, else one at either
 * end of a running head. Null when there is none, or when it may be something else: a year, a
 * chapter, or a page past the book's end. `totalPages` is 0 when unknown.
 */
export function pageNumberOf(
  lines: PageLine[],
  totalPages: number,
): number | null {
  const fits = (found: string | undefined): number | null => {
    const page = found === undefined ? null : parseDigits(found);
    if (page === null) return null;
    if (totalPages > 0) return page <= totalPages ? page : null;
    return page >= YEARS.from && page <= YEARS.to ? null : page;
  };
  const edges = edgeLines(lines)
    .filter(l => l.confidence >= SURE)
    .sort((a, b) => b.confidence - a.confidence)
    .map(l => l.text.trim());
  for (const text of edges) {
    const page = fits(ALONE.exec(text)?.[1]);
    if (page !== null) return page;
  }
  for (const text of edges) {
    if (PARTS.test(text) || text.split(/\s+/).length > HEAD_WORDS) continue;
    const page = fits((AT_START.exec(text) ?? AT_END.exec(text))?.[1]);
    if (page !== null) return page;
  }
  return null;
}

const CUT = '[…]';

/**
 * Chosen lines as one text. A word split by a hyphen at a line's end is mended; before a capital
 * or a number the hyphen stays. Null stands for lines left out between two chosen ones.
 */
export function joinLines(lines: (string | null)[]): string {
  let out = '';
  for (const line of lines) {
    const text = line === null ? CUT : line.trim();
    if (text === '') continue;
    if (out === '') out = text;
    else if (/\p{L}\u00ad$/u.test(out)) out = out.slice(0, -1) + text;
    else if (/[\p{L}\p{M}][-\u2010]$/u.test(out) && /^[\p{L}\p{N}]/u.test(text))
      out = (/^[\p{Ll}\p{Lo}]/u.test(text) ? out.slice(0, -1) : out) + text;
    else out = `${out} ${text}`;
  }
  return out;
}

/** The words of a line, to tap: no marks round them, and no numbers. */
export function wordsOf(line: string): string[] {
  return line
    .split(/[\s\u2013\u2014/]+/)
    .map(word =>
      word.replace(/^[^\p{L}]+/u, '').replace(/[^\p{L}\p{M}]+$/u, ''),
    )
    .filter(word => word !== '');
}

/** Whether enough was read to show: some text, or a page number alone. */
export function readable(lines: PageLine[]): boolean {
  const sure = lines.filter(l => l.confidence >= SURE).map(l => l.text.trim());
  const letters = sure.join('').replace(/[^\p{L}]/gu, '').length;
  return letters >= FEWEST_LETTERS || sure.some(text => ALONE.test(text));
}

/**
 * Pages are scanned from a copy you have: one you own, or one you are borrowing now (user's
 * decision 2026-12-18). Borrowing never marks it as owned.
 */
export function canScanPages(
  book: { owned?: boolean },
  loan: Pick<Loan, 'role' | 'state' | 'restored'> | null,
): boolean {
  return (
    book.owned === true ||
    (loan?.role === 'borrower' && loan.state === 'active' && !loan.restored)
  );
}
