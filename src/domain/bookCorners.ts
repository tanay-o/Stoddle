// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Photographing a book (1.2, F27): the frame on the camera, the four corners placed on the photo,
 * and the flat picture they make. `findCorners` looks for the book near the frame, so the reader
 * only checks; when it isn't sure it says nothing and the corners wait on the frame.
 *
 * A `Quad` is top left, top right, bottom right, bottom left, as parts of the photo's width and
 * height (0 to 1): x, y, x, y, …
 */
import { BOOK, bookThickness } from './book3d';
import type { CopySide } from './bookCopy';

export type Quad = number[];

/** A picture's pixels, four numbers each: red, green, blue and how solid. */
export interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

/** The most kept of a straightened side; a cover is as large as Open Library's large ones. */
export const KEPT = { width: 600, height: 900 } as const;

/** The part of the camera's view the frame fills, and the thinnest a spine's frame gets, in points. */
const FILL = { width: 0.72, height: 0.84 } as const;
const THINNEST = 28;

/** The frame for one side in a view `width` × `height` points. A spine's is a guess from the pages. */
export function frameFor(
  side: CopySide,
  pages: number,
  width: number,
  height: number,
): Quad {
  const shape =
    (side === 'spine' ? bookThickness(pages) : BOOK.width) / BOOK.height;
  const tall = Math.min(height * FILL.height, (width * FILL.width) / shape);
  const wide = Math.max(THINNEST, tall * shape);
  const x = (1 - wide / width) / 2;
  const y = (1 - tall / height) / 2;
  return [x, y, 1 - x, y, 1 - x, 1 - y, x, 1 - y];
}

/** Places in a view, found in the photo behind it: the photo fills the view, its middle showing. */
export function inPhoto(
  quad: Quad,
  viewWidth: number,
  viewHeight: number,
  photoWidth: number,
  photoHeight: number,
): Quad {
  const scale = Math.max(viewWidth / photoWidth, viewHeight / photoHeight);
  const across = viewWidth / (photoWidth * scale);
  const down = viewHeight / (photoHeight * scale);
  return quad.map((v, i) =>
    i % 2 ? (1 - down) / 2 + v * down : (1 - across) / 2 + v * across,
  );
}

/** One corner moved by a part of the photo, never out of it. The others stay. */
export function moveCorner(
  quad: Quad,
  corner: number,
  dx: number,
  dy: number,
): Quad {
  'worklet';
  const next = quad.slice();
  next[corner * 2] = Math.max(0, Math.min(1, quad[corner * 2] + dx));
  next[corner * 2 + 1] = Math.max(0, Math.min(1, quad[corner * 2 + 1] + dy));
  return next;
}

/** The size of the flat picture: as wide for its height as the book is, and no larger than `most`. */
export function straightSize(
  quad: Quad,
  photoWidth: number,
  photoHeight: number,
  most: { width: number; height: number } = KEPT,
): { width: number; height: number } {
  const side = (a: number, b: number) =>
    Math.hypot(
      (quad[a * 2] - quad[b * 2]) * photoWidth,
      (quad[a * 2 + 1] - quad[b * 2 + 1]) * photoHeight,
    );
  const wide = Math.max(1, (side(0, 1) + side(3, 2)) / 2);
  const tall = Math.max(1, (side(0, 3) + side(1, 2)) / 2);
  const scale = Math.min(1, most.width / wide, most.height / tall);
  return {
    width: Math.max(1, Math.round(wide * scale)),
    height: Math.max(1, Math.round(tall * scale)),
  };
}

/**
 * The 3 × 3 matrix, row by row, that lays the four points `from` on the four points `to` as a flat
 * thing seen at an angle. Null when the points make no shape.
 */
export function mapping(
  from: readonly number[],
  to: readonly number[],
): number[] | null {
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = [from[i * 2], from[i * 2 + 1]];
    const [u, v] = [to[i * 2], to[i * 2 + 1]];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let i = 0; i < 8; i++) {
    let best = i;
    for (let r = i + 1; r < 8; r++)
      if (Math.abs(rows[r][i]) > Math.abs(rows[best][i])) best = r;
    [rows[i], rows[best]] = [rows[best], rows[i]];
    if (Math.abs(rows[i][i]) < 1e-9) return null;
    for (let r = 0; r < 8; r++) {
      if (r === i) continue;
      const times = rows[r][i] / rows[i][i];
      for (let c = i; c < 9; c++) rows[r][c] -= times * rows[i][c];
    }
  }
  return [...rows.map((row, i) => row[8] / row[i]), 1];
}

/** How far from the frame an edge is looked for, and how far it may lean, as parts of the photo. */
const REACH = 0.13;
const LEAN = 0.09;
/** Places looked at along an edge, and how much of each end is left out: corners are worn. */
const STOPS = 56;
const ENDS = 0.06;
/** A step in colour that counts as an edge, and one as clear as it needs to be. */
const FAINT = 13;
const CLEAR = 60;
/** The least part of an edge that must show for it to be believed. */
const SURE = 0.62;
/** Edges kept for each side, and how far apart two have to be to count as two, in pixels. */
const CHOICES = 5;
const APART = 3.5;
/** How much the corners count beside the edges, and how good they must be to be believed. */
const CORNERS = 1.1;
const CORNER_SURE = 0.42;
/** Places looked at on each side of a corner, and how far they reach, as a part of the edge. */
const TIPS = 6;
const TIP = 0.13;
/** Of two books found, the larger is likelier: covers have frames printed in them. */
const LARGER = 0.35;
/**
 * The pages under a cover and its shadow make edges just outside the cover's own. So an edge this
 * close inside the best one, as a part of the photo, is the cover's when it is nearly as good.
 */
const STRIP = 0.021;
const NEARLY = 0.6;
/** Beside a spine its own cover may show, up to this much of the frame's width further out. */
const BESIDE = 0.6;

/** A line across the photo in pixels: where it is at the frame's two ends, and how good an edge. */
interface Edge {
  from: number;
  to: number;
  score: number;
}

/**
 * The best few straight edges near one side of the frame, best first. `step(along, across)` is how much the
 * colour changes there; the edge runs from `start` to `end` and is about `near` across.
 */
function findEdges(
  step: (along: number, across: number) => number,
  start: number,
  end: number,
  near: number,
  reach: number,
  lean: number,
  limit: number,
): Edge[] {
  const low = Math.max(3, Math.ceil(near - reach));
  const high = Math.min(limit - 4, Math.floor(near + reach));
  const span = high - low + 1;
  if (span < 3) return [];
  const steps = new Float32Array(STOPS * span);
  for (let s = 0; s < STOPS; s++) {
    const along = Math.round(
      start + (end - start) * (ENDS + ((1 - 2 * ENDS) * s) / (STOPS - 1)),
    );
    for (let k = 0; k < span; k++) steps[s * span + k] = step(along, low + k);
  }
  const at = (a: number, b: number, s: number) =>
    a + (b - a) * (ENDS + ((1 - 2 * ENDS) * s) / (STOPS - 1));
  // How much of the line lies on an edge, then how clear that edge is. Nearer the frame wins a tie.
  const worth = (a: number, b: number) => {
    let seen = 0;
    let clear = 0;
    for (let s = 0; s < STOPS; s++) {
      const k = Math.round(at(a, b, s));
      if (k < 0 || k >= span) continue;
      const value = steps[s * span + k];
      if (value > FAINT) seen++;
      clear += Math.min(value, CLEAR);
    }
    const middle = Math.abs(low + (a + b) / 2 - near) / reach;
    return {
      seen: seen / STOPS,
      score:
        (seen / STOPS) *
        (0.35 + (0.65 * clear) / STOPS / CLEAR) *
        (1 - 0.12 * middle),
    };
  };
  const all: { a: number; b: number; seen: number; score: number }[] = [];
  for (let a = 0; a < span; a += 2)
    for (let b = 0; b < span; b += 2)
      if (Math.abs(a - b) <= lean) {
        const found = worth(a, b);
        if (found.seen >= SURE) all.push({ a, b, ...found });
      }
  all.sort((one, other) => other.score - one.score);
  const chosen: typeof all = [];
  for (const one of all) {
    if (chosen.length === CHOICES) break;
    if (
      chosen.every(
        c => Math.abs(c.a - one.a) + Math.abs(c.b - one.b) > APART * 2,
      )
    )
      chosen.push(one);
  }
  return chosen.map(coarse => {
    let best = coarse;
    for (let da = -1; da <= 1; da++)
      for (let db = -1; db <= 1; db++) {
        const [a, b] = [coarse.a + da, coarse.b + db];
        const found = worth(a, b);
        if (found.score > best.score) best = { a, b, ...found };
      }
    return { ...settle(best.a, best.b), score: best.score };
  });

  /** Between pixels: the middle of the step at each stop, and the line through those. */
  function settle(a: number, b: number): { from: number; to: number } {
    let n = 0;
    let [sx, sy, sxx, sxy] = [0, 0, 0, 0];
    for (let s = 0; s < STOPS; s++) {
      const middle = Math.round(at(a, b, s));
      let weight = 0;
      let sum = 0;
      for (let k = middle - 2; k <= middle + 2; k++) {
        if (k < 0 || k >= span) continue;
        const value = steps[s * span + k];
        if (value <= FAINT) continue;
        weight += value;
        sum += value * k;
      }
      if (weight === 0) continue;
      const x = ENDS + ((1 - 2 * ENDS) * s) / (STOPS - 1);
      const y = sum / weight;
      n++;
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
    }
    const spread = n * sxx - sx * sx;
    if (n < 3 || spread === 0) return { from: low + a, to: low + b };
    const slope = (n * sxy - sx * sy) / spread;
    const from = low + (sy - slope * sx) / n;
    return { from, to: from + slope };
  }
}

/**
 * The book's corners in a photo taken with `frame` over it, or null when its edges don't stand out
 * from what is round them. One edge that can't be seen is taken from the frame.
 */
export function findCorners(photo: Pixels, frame: Quad): Quad | null {
  const { data, width, height } = photo;
  // The largest change of any one colour, so a red book shows on a green table of its brightness.
  const change = (one: number, other: number, next: number) => {
    let most = 0;
    for (let c = 0; c < 3; c++) {
      const step = Math.abs(
        data[one + c] +
          data[one + c + next] +
          data[one + c - next] -
          data[other + c] -
          data[other + c + next] -
          data[other + c - next],
      );
      if (step > most) most = step;
    }
    return most / 3;
  };
  const upright = (y: number, x: number) => {
    const i = (Math.max(1, Math.min(height - 2, y)) * width + x) * 4;
    return change(i - 8, i + 8, width * 4);
  };
  const level = (x: number, y: number) => {
    const i = (y * width + Math.max(1, Math.min(width - 2, x))) * 4;
    return change(i - width * 8, i + width * 8, 4);
  };
  const [left, top, right] = [
    frame[0] * width,
    frame[1] * height,
    frame[2] * width,
  ];
  const bottom = frame[5] * height;
  // Never past the frame's middle, or a thin spine's two edges could be the same one.
  const across = Math.min(REACH * width, (right - left) * 0.48);
  const down = REACH * width;
  const lean = LEAN * width;
  const found = [
    findEdges(level, left, right, top, down, lean, height),
    findEdges(upright, top, bottom, right, across, lean, width),
    findEdges(level, left, right, bottom, down, lean, height),
    findEdges(upright, top, bottom, left, across, lean, width),
  ];
  if (found.filter(edges => edges.length > 0).length < 3) return null;
  const [tops, rights, bottoms, lefts] = [top, right, bottom, left].map(
    (place, i) =>
      found[i].length > 0 ? found[i] : [{ from: place, to: place, score: 0 }],
  );

  const leanUp = (up: Edge) => (up.to - up.from) / (bottom - top);
  const leanFlat = (flat: Edge) => (flat.to - flat.from) / (right - left);
  /** Where an upright edge crosses a level one. */
  const cross = (up: Edge, flat: Edge): [number, number] => {
    const [one, other] = [leanUp(up), leanFlat(flat)];
    const x =
      (up.from + one * (flat.from - other * left - top)) / (1 - one * other);
    return [x, flat.from + other * (x - left)];
  };
  /**
   * How much an edge ends at a corner: it shows just before it and not just past it. A book's do;
   * the lines of a tablecloth, or of a table, run on.
   */
  const ends = (
    step: (along: number, across: number) => number,
    corner: number,
    away: number,
    place: number,
    slope: number,
    size: number,
    limit: number,
  ): number => {
    let sum = 0;
    for (let i = 1; i <= TIPS; i++) {
      const far = (away * (i + 1)) / (TIPS + 1);
      for (const way of [-1, 1]) {
        const along = Math.round(corner + way * far);
        const over = Math.round(place + slope * way * far);
        if (along < 1 || along > size - 2 || over < 3 || over > limit - 4)
          continue;
        const near = Math.max(
          step(along, over - 1),
          step(along, over),
          step(along, over + 1),
        );
        if (near > FAINT * 1.3) sum -= way;
      }
    }
    return sum / TIPS;
  };
  const isSpine = right - left < (bottom - top) * 0.4;
  /** The book four edges make: its corners, and how good a book it is. Null for no book at all. */
  const judge = ([t, r, b, l]: Edge[]) => {
    const points = [cross(l, t), cross(r, t), cross(r, b), cross(l, b)];
    const [tl, tr, br, bl] = points;
    const wide = Math.min(tr[0] - tl[0], br[0] - bl[0]);
    const tall = Math.min(bl[1] - tl[1], br[1] - tr[1]);
    if (wide < 6 || tall < 6) return null;
    const [tipX, tipY] = [Math.max(6, wide * TIP), tall * TIP];
    let corners = 0;
    points.forEach(([x, y], i) => {
      const flat = i < 2 ? t : b;
      const up = i % 3 === 0 ? l : r;
      // Away from the book: left of a left corner, above a top one.
      corners +=
        ends(
          level,
          x,
          i % 3 === 0 ? -tipX : tipX,
          y,
          leanFlat(flat),
          width,
          height,
        ) +
        ends(upright, y, i < 2 ? -tipY : tipY, x, leanUp(up), height, width);
    });
    corners /= 8;
    const size = (wide * tall) / ((right - left) * (bottom - top));
    return {
      points,
      corners,
      score:
        (t.score + r.score + b.score + l.score) / 4 +
        CORNERS * corners +
        (isSpine ? 0 : LARGER) * Math.min(1.3, size),
    };
  };
  let best: Edge[] | null = null;
  let most = -Infinity;
  for (const t of tops)
    for (const r of rights)
      for (const b of bottoms)
        for (const l of lefts) {
          const score = judge([t, r, b, l])?.score ?? -Infinity;
          if (score > most) [best, most] = [[t, r, b, l], score];
        }
  if (!best) return null;
  let edges = best;
  [tops, rights, bottoms, lefts].forEach((choices, i) => {
    // Inside is down for the top edge and right for the left one.
    const inward = i === 0 || i === 3 ? 1 : -1;
    const middle = (edge: Edge) => (edge.from + edge.to) / 2;
    const own = edges[i];
    const now = judge(edges)?.corners ?? 0;
    const inner = choices
      .filter(edge => {
        const gap = (middle(edge) - middle(own)) * inward;
        const limit =
          isSpine && i % 2 === 1 ? (right - left) * BESIDE : STRIP * width;
        return (
          gap > 0 &&
          gap < limit &&
          edge.score > own.score * (isSpine ? 0.5 : NEARLY)
        );
      })
      .sort((a, b) => (middle(b) - middle(a)) * inward);
    for (const edge of inner) {
      const swapped = edges.map((e, k) => (k === i ? edge : e));
      if ((judge(swapped)?.corners ?? 0) < now - 0.1) continue;
      edges = swapped;
      break;
    }
  });
  const book = judge(edges);
  if (!book || book.corners < CORNER_SURE) return null;
  return book.points.flatMap(([x, y]) => [
    Math.max(0, Math.min(1, (x + 0.5) / width)),
    Math.max(0, Math.min(1, (y + 0.5) / height)),
  ]);
}
