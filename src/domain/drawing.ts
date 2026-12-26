// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a reader draws on their own page (1.2, F24): strokes of a pen or a highlighter, in the page's
 * own points. They are kept as lines rather than a picture, so they stay sharp and small, and one can
 * be rubbed out. What runs while a finger moves is a worklet.
 */
import { LEAF } from './book3d';

export const PEN_COLOURS = ['blue', 'black', 'red', 'green'] as const;
export const MARKER_COLOURS = ['yellow', 'pink', 'blue', 'green'] as const;
export type PenColour = (typeof PEN_COLOURS)[number];
export type MarkerColour = (typeof MARKER_COLOURS)[number];

export type Stroke = { points: number[] } & (
  | { tool: 'pen'; colour: PenColour }
  | { tool: 'highlighter'; colour: MarkerColour }
);
export type Ink = Stroke extends infer S
  ? S extends Stroke
    ? Omit<S, 'points'>
    : never
  : never;

/** How wide each tool draws, and how much of what is under it a highlighter covers. */
export const STROKE_WIDE = { pen: 1.7, highlighter: 10 } as const;
export const MARKER_COVERS = 0.42;
/** How near a stroke the eraser needs to come. */
export const ERASER = 7;

/** The most kept on one page: far more than a full one, and little enough to send and to paint. */
export const MOST_STROKES = 600;
export const MOST_POINTS = 8000;
/** What can be drawn on: how large it is, and the most it holds. */
export interface Room {
  width: number;
  height: number;
  strokes: number;
  points: number;
}
export const PAGE_ROOM: Room = {
  ...LEAF,
  strokes: MOST_STROKES,
  points: MOST_POINTS,
};
/** A finger that doesn't lift starts a new stroke after this many. */
export const STROKE_POINTS = 600;
/** Points nearer than this to the line without them are left out. */
const LOOSE = 0.35;
/** How far past the paper a stroke may go: it is cut there. */
const PAST = 6;

const tenth = (n: number) => Math.round(n * 10) / 10;

/** How far point `p` is from the line between `a` and `b`; each is where its x is in the list. */
function strays(points: readonly number[], p: number, a: number, b: number) {
  const [ax, ay, bx, by] = [points[a], points[a + 1], points[b], points[b + 1]];
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy;
  const t =
    long === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((points[p] - ax) * dx + (points[p + 1] - ay) * dy) / long,
          ),
        );
  return Math.hypot(points[p] - ax - dx * t, points[p + 1] - ay - dy * t);
}

/** A drawn line with only the points its shape needs (Douglas and Peucker), to a tenth of a point. */
export function thinned(points: readonly number[]): number[] {
  const last = points.length - 2;
  if (last <= 2) return points.map(tenth);
  const keep = new Set([0, last]);
  const spans: [number, number][] = [[0, last]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [a, b] = span;
    let far = 0;
    let at = -1;
    for (let p = a + 2; p < b; p += 2) {
      const off = strays(points, p, a, b);
      if (off > far) [far, at] = [off, p];
    }
    if (at < 0 || far <= LOOSE) continue;
    keep.add(at);
    spans.push([a, at], [at, b]);
  }
  return [...keep]
    .sort((a, b) => a - b)
    .flatMap(p => [tenth(points[p]), tenth(points[p + 1])]);
}

const pointsOf = (strokes: readonly Stroke[]) =>
  strokes.reduce((n, s) => n + s.points.length / 2, 0);

/** The drawing with one more stroke; null when what it is on can hold no more. */
export function withStroke(
  strokes: readonly Stroke[],
  ink: Ink,
  drawn: readonly number[],
  room: Room = PAGE_ROOM,
): Stroke[] | null {
  if (drawn.length < 2) return [...strokes];
  const stroke = { ...ink, points: thinned(drawn) } as Stroke;
  const next = [...strokes, stroke];
  return next.length > room.strokes || pointsOf(next) > room.points
    ? null
    : next;
}

/** The drawing without the strokes the eraser touched on its way along `path`. */
export function rubbedOut(
  strokes: readonly Stroke[],
  path: readonly number[],
): Stroke[] {
  return strokes.filter(({ points, tool }) => {
    const near = ERASER + STROKE_WIDE[tool] / 2;
    for (let e = 0; e < path.length; e += 2)
      for (let p = 0; p < points.length; p += 2) {
        const b = Math.min(p + 2, points.length - 2);
        if (
          strays(
            [
              ...path.slice(e, e + 2),
              ...points.slice(p, p + 2),
              ...points.slice(b, b + 2),
            ],
            0,
            2,
            4,
          ) <= near
        )
          return false;
      }
    return true;
  });
}

/** A stroke as an SVG path: a smooth line through the middle of each pair of points. */
export function strokePath(points: readonly number[]): string {
  'worklet';
  const last = points.length - 2;
  if (last < 0) return '';
  const at = (p: number) =>
    `${Math.round(points[p] * 10) / 10} ${Math.round(points[p + 1] * 10) / 10}`;
  // A dot: a round end needs some length to show.
  if (last === 0) return `M${at(0)}l0.1 0`;
  let path = `M${at(0)}`;
  for (let p = 2; p < last; p += 2)
    path += `Q${at(p)} ${Math.round((points[p] + points[p + 2]) * 5) / 10} ${
      Math.round((points[p + 1] + points[p + 3]) * 5) / 10
    }`;
  return `${path}L${at(last)}`;
}

/** A drawing as it was saved or sent, without what this version can't draw. */
export function readDrawing(value: unknown, room: Room = PAGE_ROOM): Stroke[] {
  let saved: unknown = value;
  if (typeof value === 'string')
    try {
      saved = JSON.parse(value);
    } catch {
      return [];
    }
  if (!Array.isArray(saved)) return [];
  const strokes: Stroke[] = [];
  let left = room.points;
  for (const one of saved.slice(0, room.strokes)) {
    if (typeof one !== 'object' || one === null) continue;
    const { tool, colour, points } = one as Record<string, unknown>;
    if (
      !Array.isArray(points) ||
      points.length < 2 ||
      points.length % 2 !== 0 ||
      !points.every(n => typeof n === 'number' && Number.isFinite(n))
    )
      continue;
    left -= points.length / 2;
    if (left < 0) break;
    const inside = (points as number[]).map((n, i) =>
      Math.max(-PAST, Math.min((i % 2 ? room.height : room.width) + PAST, n)),
    );
    const pen = PEN_COLOURS.find(c => c === colour);
    const marker = MARKER_COLOURS.find(c => c === colour);
    if (tool === 'pen' && pen)
      strokes.push({ tool, colour: pen, points: inside });
    else if (tool === 'highlighter' && marker)
      strokes.push({ tool, colour: marker, points: inside });
  }
  return strokes;
}
