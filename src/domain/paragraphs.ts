// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cleans up a scanned page (1.2, F23): its printed lines become paragraphs that flow, a word split
 * at a line's end is mended, and the page number and the title printed with it go. Any other line
 * stays, notes in pen included, and where the page's shape says little the lines are joined.
 */
import {
  ALONE,
  AT_END,
  AT_START,
  FULL_PAGE,
  HEAD_WORDS,
  PARTS,
  downPage,
  edgeLines,
  joinLines,
  level,
  pageNumberOf,
  parseDigits,
  thickness,
} from './pageText';
import type { PageLine } from './pageText';

/** Between two paragraphs. */
const BREAK = '\n';

/** A sentence ends here, whatever quotes or brackets close after it. */
const CLOSES = /[.!?…:;।॥]['"’”»)\]]*$/;
const SPLIT = /[\p{L}\p{M}][-\u00ad\u2010]$/u;

/** More than this many steps from the line above: there is room between them. */
const GAP = 1.6;
/** A running head is nearer the text than this many steps; a chapter's title may be further. */
const HEAD_GAP = 3.5;
/** A running head is no taller than the text, give or take what the reader measures. */
const HEAD_TALL = 1.25;
/** Of the text's width, how far short a paragraph's last line ends when nothing else shows it. */
const SHORT = 0.2;
/** A line ending nearer the right edge than this is full. */
const FULL = 0.12;
/** With fewer full lines than this share, the lines are broken on purpose, as in verse. */
const VERSE = 0.35;
/** An indent, as parts of the text's width. */
const INDENT = { from: 0.015, to: 0.1, step: 0.005 };

const at = (values: number[], share: number) =>
  [...values].sort((a, b) => a - b)[
    Math.min(values.length - 1, Math.floor(values.length * share))
  ] ?? 0;

/** The curve through the points, as steep as `degree` lets it, by least squares. */
function curve(
  points: { x: number; y: number }[],
  degree: number,
): (y: number) => number {
  const n = Math.min(degree, points.length - 1) + 1;
  const rows = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n + 1 }, (_unused, j) =>
      points.reduce((sum, p) => sum + p.y ** i * (j < n ? p.y ** j : p.x), 0),
    ),
  );
  for (let i = 0; i < n; i++) {
    // Lines at one height can't tell a slope: the least of ones keeps the sums solvable.
    rows[i]![i]! += 1e-9;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const times = rows[k]![i]! / rows[i]![i]!;
      for (let j = i; j <= n; j++) rows[k]![j]! -= times * rows[i]![j]!;
    }
  }
  const terms = rows.map((row, i) => row[n]! / row[i]!);
  return y => terms.reduce((sum, term, i) => sum + term * y ** i, 0);
}

interface Shape {
  /** How far in from the margin each line starts. */
  starts: number[];
  /** What counts as an indent, or infinity on a page without any. */
  indent: number;
}

/**
 * The page's left margin, which bends and leans in a photo by about as much as an indent. Tries
 * each size of indent, sorting the lines into those at the margin and those in from it.
 */
function shapeOf(lines: PageLine[], downs: number[], width: number): Shape {
  const top = Math.min(...downs);
  const tall = Math.max(...downs) - top || 1;
  const points = lines.map((l, i) => ({ x: l.x, y: (downs[i]! - top) / tall }));
  const degree = lines.length < 6 ? 0 : lines.length < 12 ? 1 : 2;
  const most = 0.03 * width;

  function fit(indent: number) {
    let margin = curve(points, Math.min(degree, 1));
    // From the middle of all the lines to the middle of those at the margin.
    const first = margin;
    margin = y => first(y) - indent / 2;
    let inside: boolean[] = [];
    for (let turn = 0; turn < 12; turn++) {
      const off = points.map(p => p.x - margin(p.y));
      const now = off.map(o => o > indent / 2);
      if (turn > 0 && now.every((is, i) => is === inside[i])) break;
      inside = now;
      const near = points
        .map((p, i) => ({ y: p.y, x: p.x - (now[i] ? indent : 0) }))
        .filter((p, i) => {
          const far = Math.abs(off[i]! - (now[i] ? indent : 0));
          return far < Math.max(indent, 2 * most);
        });
      if (near.length === 0) break;
      margin = curve(near, degree);
    }
    const starts = points.map(p => p.x - margin(p.y));
    const off = starts.map((s, i) => Math.abs(s - (inside[i] ? indent : 0)));
    const cost = off.reduce((sum, o) => sum + Math.min(o, most), 0);
    return { starts, inside, cost, slip: at(off, 0.5) };
  }

  const plain = fit(0);
  let best: (ReturnType<typeof fit> & { indent: number }) | null = null;
  for (let part = INDENT.from; part <= INDENT.to; part += INDENT.step) {
    const indent = part * width;
    const now = fit(indent);
    const count = now.inside.filter(Boolean).length;
    const fits =
      count > 0 &&
      lines.length - count >= Math.max(1, lines.length * 0.1) &&
      indent > 3 * now.slip;
    if (fits && (!best || now.cost < best.cost)) best = { ...now, indent };
  }
  return best && best.cost < 0.7 * plain.cost
    ? { starts: best.starts, indent: best.indent / 2 }
    : { starts: plain.starts, indent: Infinity };
}

/** How far apart the page's lines are. */
function stepOf(downs: number[]): number {
  const steps = downs.slice(1).map((d, i) => d - downs[i]!);
  return at(
    steps.filter(s => s > 0),
    0.5,
  );
}

/** Without the page number, and the title printed at the top of every page or beside the number. */
function withoutNumber(lines: PageLine[]): PageLine[] {
  const number = pageNumberOf(lines, 0);
  const is = (found: string | undefined) =>
    found !== undefined && number !== null && parseDigits(found) === number;
  const edges = new Set(edgeLines(lines));
  const alone = lines.find(
    l => edges.has(l) && is(ALONE.exec(l.text.trim())?.[1]),
  );
  const rest = lines.filter(l => l !== alone);
  const first = rest[0];
  if (!first) return rest;

  const downs = rest.map(downPage(rest));
  const step = stepOf(downs);
  const width = at(
    rest.map(l => l.width),
    0.85,
  );
  const left = at(
    rest.map(l => l.x),
    0.3,
  );
  const numberIn = (text: string) => {
    const [start, end] = [AT_START.exec(text), AT_END.exec(text)];
    return is(start?.[1]) ? start : is(end?.[1]) ? end : null;
  };
  /** Stands off from the text beside it. */
  const apart = (i: number) => {
    const next = i === 0 ? 1 : i;
    return (
      downs[next]! - downs[next - 1]! > 1.3 * step ||
      Math.abs(rest[i]!.x - left) > 0.15 * width
    );
  };

  const text = first.text.trim();
  if (alone ? level(alone, first) || level(first, alone) : false)
    return rest.slice(1);
  if (!alone && edges.has(first) && numberIn(text) && rest.length > 1)
    return apart(0) ? rest.slice(1) : rest;

  const words = text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
  const room = rest.length > 1 ? downs[1]! - downs[0]! : 0;
  const head =
    rest.length >= FULL_PAGE &&
    words.length <= HEAD_WORDS &&
    !CLOSES.test(text) &&
    !PARTS.test(text) &&
    room > GAP * step &&
    room < HEAD_GAP * step &&
    thickness(first) < HEAD_TALL * at(rest.map(thickness), 0.5);
  const body = head ? rest.slice(1) : rest;
  if (alone) return body;

  return body.flatMap(l => {
    const match = edges.has(l) ? numberIn(l.text.trim()) : null;
    if (!match || !apart(rest.indexOf(l))) return [l];
    const said = l.text.trim();
    const letters = said.replace(/[^\p{L}\p{M}\s]/gu, '').trim();
    // Set in capitals, or with an ornament or its gap by the number: the book's title, not a note.
    const title =
      /\s{2}/.test(said) ||
      (letters !== letters.toLowerCase() &&
        letters === letters.toUpperCase()) ||
      (said.match(/(?:\d+|[०-९]+)/g) ?? []).length > 1;
    if (title) return [];
    const digits = match[1]!;
    const kept = said.startsWith(digits)
      ? said.slice(digits.length)
      : said.slice(0, -digits.length);
    return [{ ...l, text: kept.trim() }];
  });
}

/** One page's lines, from `inReadingOrder`, as its text: a paragraph a line. */
export function paragraphsOf(lines: PageLine[]): string {
  const body = withoutNumber(lines);
  if (body.length === 0) return '';
  const width = at(
    body.map(l => l.width),
    0.85,
  );
  const downs = body.map(downPage(body));
  const step = stepOf(downs);
  const { starts, indent } = shapeOf(body, downs, width);
  const ends = body.map((l, i) => starts[i]! + l.width);
  const right = at(ends, 0.85);
  const shorts = ends.map(end => (right - end) / width);
  const verse =
    shorts.filter(s => s < FULL).length < Math.max(VERSE * body.length, 1);

  const starting = (i: number): boolean => {
    const before = body[i - 1]!.text.trim();
    if (SPLIT.test(before)) return false;
    const [short, closes] = [shorts[i - 1]!, CLOSES.test(before)];
    if (downs[i]! - downs[i - 1]! > GAP * step) return true;
    if (starts[i]! > indent)
      // A letter or a list set in from the margin goes on from line to line.
      return !(starts[i - 1]! > indent && short < FULL && !closes);
    return verse ? short > FULL : short > SHORT && closes;
  };
  const paragraphs: string[][] = [];
  body.forEach((l, i) => {
    if (i === 0 || starting(i)) paragraphs.push([l.text]);
    else paragraphs[paragraphs.length - 1]!.push(l.text);
  });
  return paragraphs
    .map(p => joinLines(p))
    .filter(p => p !== '')
    .join(BREAK);
}
