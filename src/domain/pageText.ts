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
  /** How far the line falls for each width of the photo, as a part of its height. */
  lean?: number;
  /**
   * The gaps between its words: where the next word starts in `text`, and the gap's place across
   * the photo. Apple's Vision can read the lines of two pages as one; it is parted at one of these.
   */
  breaks?: { at: number; x: number }[];
}

/** The line's own thickness: its box is taller when it leans. */
export const thickness = (l: PageLine) =>
  Math.max(l.height * 0.25, l.height - Math.abs(l.lean ?? 0) * l.width);

/** How far down the middle of the line would be at `x`. */
const middleAt = (l: PageLine, x: number) =>
  l.y + l.height / 2 + (l.lean ?? 0) * (x - (l.x + l.width / 2));

/** Lines read with less than this say nothing reliable. */
const SURE = 0.5;
/** Page numbers are printed this close to the top or bottom of the photo. */
const EDGE = 0.2;
/** With this many lines, the first and last of them are the page's edges, however it was framed. */
export const FULL_PAGE = 8;
/** A running head is short; a line of the book's own text is longer. */
export const HEAD_WORDS = 6;
/** A note in pen may run into a number printed at the middle of the page, this near to it. */
const NOTE_WORDS = 9;
const MIDDLE = 0.06;
/** Fewer letters than this is not a page. */
const FEWEST_LETTERS = 12;

const YEARS = { from: 1500, to: 2099 };
const DIGITS = '(\\d{1,4}|[०-९]{1,4})';
export const ALONE = new RegExp(
  `^[^\\p{L}\\p{N}]*(?:(?:page|p|पृष्ठ|पृ)[^\\p{L}\\p{N}]*)?${DIGITS}[^\\p{L}\\p{N}]*$`,
  'iu',
);
/** An ornament between the running head and the number is often read as one digit. */
const ORNAMENT = '(?:[\\d०-९][^\\p{L}\\p{N}]+)?';
export const AT_START = new RegExp(
  `^${DIGITS}[^\\p{L}\\p{N}]+${ORNAMENT}(?=\\p{L})`,
  'u',
);
export const AT_END = new RegExp(
  `[\\p{L}\\p{M}][^\\p{L}\\p{N}]+${ORNAMENT}${DIGITS}$`,
  'u',
);
/** A number after one of these counts chapters or parts, not pages. */
export const PARTS =
  /(^|[^\p{L}])(chapter|part|book|section|volume|vol|no|अध्याय|भाग|खंड|खण्ड)(?![\p{L}\p{M}])/iu;

/** Latin or Devanagari digits as a number; null for anything else, and for nought. */
export function parseDigits(text: string): number | null {
  if (!/^(\d+|[०-९]+)$/.test(text)) return null;
  const latin = text.replace(/[०-९]/g, d =>
    String(d.charCodeAt(0) - '०'.charCodeAt(0)),
  );
  return Number(latin) || null;
}

/** Parts of one printed line are closer together than this many times their thickness. */
const GAP = 2;
/** Parts of one printed line may run into each other this far; lines above each other do more. */
const INTO = 0.02;

/** The line at the left with the part at its right put on the end. */
function joined(before: PageLine, part: PageLine): PageLine {
  const y = Math.min(before.y, part.y);
  const width =
    Math.max(before.x + before.width, part.x + part.width) - before.x;
  const fall = middleAt(part, part.x + part.width) - middleAt(before, before.x);
  return {
    text: `${before.text} ${part.text}`,
    x: before.x,
    y,
    width,
    height: Math.max(before.y + before.height, part.y + part.height) - y,
    confidence: Math.min(before.confidence, part.confidence),
    ...(before.lean === undefined ? {} : { lean: fall / width }),
  };
}

/** Whether two lines are level where they meet. */
export function level(before: PageLine, part: PageLine): boolean {
  const meet = (before.x + before.width + part.x) / 2;
  return (
    Math.abs(middleAt(before, meet) - middleAt(part, meet)) <
    Math.min(thickness(before), thickness(part)) / 2
  );
}

/**
 * How far down the page a line is, compared at the middle of the page, as the lines of a leaning
 * one start at different heights.
 */
export function downPage(lines: PageLine[]): (l: PageLine) => number {
  const centre =
    (Math.min(...lines.map(l => l.x)) +
      Math.max(...lines.map(l => l.x + l.width))) /
    2;
  const leans = lines
    .filter(l => l.width > 0.1)
    .map(l => l.lean ?? 0)
    .sort((a, b) => a - b);
  const lean = leans[Math.floor(leans.length / 2)] ?? 0;
  return l => l.y + l.height / 2 + lean * (centre - (l.x + l.width / 2));
}

/**
 * One page's lines from the top down. A printed line the reader split into parts is put back
 * together, so a tap takes all of it; a page number far from its running head stays apart.
 */
export function inReadingOrder(lines: PageLine[]): PageLine[] {
  const whole: PageLine[] = [];
  const read = lines.filter(l => l.text.trim() !== '');
  for (const raw of read.sort((a, b) => a.x - b.x)) {
    const part = { ...raw, text: raw.text.trim() };
    const at = whole.findIndex(before => {
      const gap = part.x - (before.x + before.width);
      return gap > -INTO && gap <= GAP * thickness(part) && level(before, part);
    });
    if (at >= 0) whole[at] = joined(whole[at]!, part);
    else whole.push(part);
  }
  const down = downPage(whole);
  const sorted = whole.sort((a, b) => down(a) - down(b));
  // A running head and its number are on one line, read from the left.
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    if (b.x + b.width <= a.x && level(b, a)) {
      sorted[i - 1] = b;
      sorted[i] = a;
    }
  }
  return sorted;
}

/** Where two open pages meet: a gap from top to bottom that leans by `lean` over the photo. */
interface Fold {
  at: number;
  lean: number;
}
/** A page with fewer lines than this may be notes in a margin. */
const PAGE_LINES = 5;
/** Lines may reach this far over the fold: a box is a little wider than its letters. */
const OVER = 0.012;
/** This share of the lines may cross the fold: a pen note, for one. */
const CROSSING = 0.06;
/** This share may have been read across the fold, with a gap between words just there. */
const ACROSS = 0.6;
/** A gap this near the fold is the fold. */
const NEAR = 0.03;
/** A line this near the photo's side is cut by it. */
const CUT_AT = 0.012;
/** A page cut by the photo's side and narrower than this is only a sliver of one. */
const SLIVER = 0.35;

/** A page cut off by the photo's side on its outer edge. */
function isCut(page: PageLine[], side: 'left' | 'right'): boolean {
  const cut = page.filter(l =>
    side === 'left' ? l.x < CUT_AT : l.x + l.width > 1 - CUT_AT,
  );
  return cut.length > page.length / 2;
}

const foldAt = (fold: Fold, l: PageLine) =>
  fold.at + fold.lean * (l.y + l.height / 2 - 0.5);

/** The gap between a line's words nearest the fold, if one is there. */
function gapAt(l: PageLine, at: number) {
  const gaps = (l.breaks ?? []).filter(b => Math.abs(b.x - at) < NEAR);
  return gaps.sort((a, b) => Math.abs(a.x - at) - Math.abs(b.x - at))[0];
}

function splitAt(lines: PageLine[], fold: Fold) {
  const left: PageLine[] = [];
  const right: PageLine[] = [];
  const over: PageLine[] = [];
  const across: PageLine[] = [];
  /** The room between the fold and the nearest line. */
  let room = 1;
  for (const l of lines) {
    const at = foldAt(fold, l);
    const before = at - (l.x + l.width);
    const after = l.x - at;
    if (before > -OVER) left.push(l);
    else if (after > -OVER) right.push(l);
    else {
      (gapAt(l, at) ? across : over).push(l);
      continue;
    }
    room = Math.min(room, Math.max(before, after));
  }
  return { fold, left, right, over, across, room };
}
type Split = ReturnType<typeof splitAt>;

/** Whether a fold there leaves a page each side. Few lines are a page only beside a cut one. */
function makesPages({ left, right, over, across }: Split): boolean {
  const all = left.length + right.length + over.length + across.length;
  if (over.length > all * CROSSING || across.length > all * ACROSS)
    return false;
  if (left.length >= PAGE_LINES && right.length >= PAGE_LINES) return true;
  return (
    (left.length >= PAGE_LINES && right.length > 0 && isCut(left, 'left')) ||
    (right.length >= PAGE_LINES && left.length > 0 && isCut(right, 'right'))
  );
}

/** Whether `a` is the better fold: fewer lines over it, more on the smaller page, more room. */
function better(a: Split, b: Split): boolean {
  const order = (s: Split) => [
    -2 * s.over.length - s.across.length,
    Math.min(s.left.length, s.right.length),
    s.room,
  ];
  const [x, y] = [order(a), order(b)];
  const at = x.findIndex((value, i) => value !== y[i]);
  return at >= 0 && x[at]! > y[at]!;
}

/** A line read across the fold, as the two lines it is. */
function parted(l: PageLine, fold: Fold): [PageLine, PageLine] {
  const { at, x } = gapAt(l, foldAt(fold, l))!;
  const breaks = l.breaks ?? [];
  const part = (text: string, from: number, to: number): PageLine => {
    const width = to - from;
    const height = thickness(l) + Math.abs(l.lean ?? 0) * width;
    return {
      ...l,
      text: text.trim(),
      x: from,
      width,
      y: middleAt(l, (from + to) / 2) - height / 2,
      height,
    };
  };
  return [
    {
      ...part(l.text.slice(0, at), l.x, x),
      breaks: breaks.filter(b => b.at < at),
    },
    {
      ...part(l.text.slice(at), x, l.x + l.width),
      breaks: breaks.filter(b => b.at > at).map(b => ({ ...b, at: b.at - at })),
    },
  ];
}

/**
 * The page or two pages in the photo, left first, so the lines of one are never mixed with the
 * other's. A sliver of the page beside the one photographed is left out. Takes the lines as they
 * were read, before `inReadingOrder` puts the parts of a line together.
 */
export function pagesOf(lines: PageLine[]): PageLine[][] {
  const read = lines.filter(l => l.text.trim() !== '');
  let best: Split | null = null;
  for (let lean = -8; lean <= 8; lean++)
    for (let at = 6; at <= 94; at += 0.5) {
      const now = splitAt(read, { at: at / 100, lean: lean / 50 });
      if (makesPages(now) && (!best || better(now, best))) best = now;
    }
  if (!best) return [read];
  const { fold, left, right, over, across } = best;
  for (const l of across) {
    const [before, after] = parted(l, fold);
    left.push(before);
    right.push(after);
  }
  // Anything else over the fold goes with the page most of it is on.
  for (const l of over)
    (l.x + l.width / 2 < foldAt(fold, l) ? left : right).push(l);
  const width = (page: PageLine[]) =>
    Math.max(...page.map(l => l.x + l.width)) - Math.min(...page.map(l => l.x));
  if (isCut(left, 'left') && width(left) < SLIVER) return [right];
  if (isCut(right, 'right') && width(right) < SLIVER) return [left];
  return [left, right];
}

/** Of two pages, the one the photo was aimed at: the one nearest its middle. */
export function aimedAt(pages: PageLine[][]): number {
  const off = pages.map(page => {
    const from = Math.min(...page.map(l => l.x));
    const to = Math.max(...page.map(l => l.x + l.width));
    return Math.abs((from + to) / 2 - 0.5);
  });
  return Math.max(0, off.indexOf(Math.min(...off)));
}

/**
 * The lines where a page number is printed: near the photo's edges, or the page's own. Two at each
 * end of the page, as a note in pen may be under the number.
 */
export function edgeLines(lines: PageLine[]): PageLine[] {
  const middle = (l: PageLine) => l.y + l.height / 2;
  const sorted = [...lines].sort((a, b) => middle(a) - middle(b));
  const ends = new Set([...sorted.slice(0, 2), ...sorted.slice(-2)]);
  return lines.filter(
    l =>
      middle(l) < EDGE ||
      middle(l) > 1 - EDGE ||
      (lines.length >= FULL_PAGE && ends.has(l)),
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
    .map(l => ({ text: l.text.trim(), end: l.x + l.width }));
  const centre =
    (Math.min(...lines.map(l => l.x)) +
      Math.max(...lines.map(l => l.x + l.width))) /
    2;
  for (const { text } of edges) {
    const page = fits(ALONE.exec(text)?.[1]);
    if (page !== null) return page;
  }
  for (const { text, end } of edges) {
    const words = text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
    const most =
      lines.length >= FULL_PAGE && Math.abs(end - centre) < MIDDLE
        ? NOTE_WORDS
        : HEAD_WORDS;
    if (PARTS.test(text) || words.length > most) continue;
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

/** One word as printed, to tap: `lines` is 2 when a hyphen at a line's end splits it. */
export interface PrintedWord {
  text: string;
  line: number;
  /** Its place among the line's words. */
  at: number;
  lines: 1 | 2;
}

const printed = (line: string) => line.split(/\s+/).filter(w => w !== '');

/** The page's words in order, marks and all, with a word split over two lines as one. */
export function printedWords(lines: string[]): PrintedWord[] {
  const words: PrintedWord[] = [];
  let taken = false;
  lines.forEach((line, i) => {
    const own = printed(line);
    own.forEach((text, at) => {
      if (at === 0 && taken) {
        taken = false;
        return;
      }
      const next = printed(lines[i + 1] ?? '')[0];
      const split =
        at === own.length - 1 &&
        next !== undefined &&
        /[\p{L}\p{M}][-\u00ad\u2010]$/u.test(text) &&
        /^\p{L}/u.test(next);
      taken = split;
      words.push({
        text: split ? joinLines([text, next]) : text,
        line: i,
        at,
        lines: split ? 2 : 1,
      });
    });
  });
  return words;
}

/** The lines with one word put right. A word split over two lines moves whole to the first. */
export function withWord(
  lines: string[],
  word: PrintedWord,
  text: string,
): string[] {
  const right = text.trim().replace(/\s+/g, ' ');
  if (right === '') return lines;
  return lines.map((line, i) => {
    if (i === word.line)
      return printed(line)
        .map((w, at) => (at === word.at ? right : w))
        .join(' ');
    if (word.lines === 2 && i === word.line + 1)
      return printed(line).slice(1).join(' ');
    return line;
  });
}

/** The chosen lines as one quote, with a mark where lines between them are left out. */
export function quoteOf(lines: string[], chosen: ReadonlySet<number>): string {
  const parts: (string | null)[] = [];
  let last: number | null = null;
  for (const i of [...chosen].sort((a, b) => a - b)) {
    if (last !== null && i > last + 1) parts.push(null);
    parts.push(lines[i] ?? '');
    last = i;
  }
  return joinLines(parts);
}

/** The chosen lines next to each other round `at`, first and last; null when it isn't chosen. */
export function runAt(
  chosen: ReadonlySet<number>,
  at: number,
): [number, number] | null {
  if (!chosen.has(at)) return null;
  let [from, to] = [at, at];
  while (chosen.has(from - 1)) from--;
  while (chosen.has(to + 1)) to++;
  return [from, to];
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
