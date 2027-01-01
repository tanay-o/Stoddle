// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What sticks out of a closed copy (1.2, F27): tabs, strips, and the part of a sticky note that hangs
 * over its page's edge, each at the depth of its page. The 3D book and the flat cover on Shelf place
 * them by the same rules. What draws is a worklet.
 */
import { BOOK, LEAF } from './book3d';
import type { BookModel, BookPose } from './book3d';
import type { OwnPage } from './bookPages';
import type { Stationery } from './stationery';
import { STUCK_SIZE, gripOf } from './stuck';
import type { Side } from './stuck';

export interface BookTab {
  /** The page it is on, and which thing on it. */
  pageId: string;
  id: string;
  item: Stationery;
  side: Side;
  /** Where it starts along its edge, from the top or the hinge, and how long it is there. */
  start: number;
  long: number;
  /** How far it sticks out. */
  out: number;
  /** How deep its page is in the book: 0 at the front, 1 at the back. */
  depth: number;
  /** Of a note, how much of its own top (or side) is missing here: it is over the hinge. */
  skip: number;
}

/** The first and last page are a little inside their covers. */
const SHALLOW = 0.03;

/**
 * Where a note with this middle hangs over the page: nowhere, one edge, or two at a corner, which
 * goes with the fore edge. Over the hinge there is only the spine, so that part doesn't count.
 */
function noteEdges({
  x,
  y,
}: {
  x: number;
  y: number;
}): Pick<BookTab, 'side' | 'start' | 'long' | 'out' | 'skip'>[] {
  const { width, height } = STUCK_SIZE.note;
  const [left, top] = [x - width / 2, y - height / 2];
  const right = left + width - LEAF.width;
  const edges: ReturnType<typeof noteEdges> = [];
  if (right > 0)
    edges.push({
      side: 'right',
      start: top,
      long: height,
      out: right,
      skip: 0,
    });
  const start = Math.max(0, left);
  const level = {
    start,
    long: Math.min(LEAF.width, left + width) - start,
    skip: start - left,
  };
  if (top < 0) edges.push({ side: 'top', out: -top, ...level });
  const under = top + height - LEAF.height;
  if (under > 0) edges.push({ side: 'bottom', out: under, ...level });
  return edges;
}

/** The part of a note that sticks out here, in points of the note, from its top left. */
export function noteCut({
  side,
  long,
  out,
  skip,
}: Pick<BookTab, 'side' | 'long' | 'out' | 'skip'>) {
  'worklet';
  const { width, height } = STUCK_SIZE.note;
  if (side === 'right') return { x: width - out, y: 0, width: out, height };
  return {
    x: skip,
    y: side === 'top' ? 0 : height - out,
    width: long,
    height: out,
  };
}

/**
 * What takes a point of the note to the canvas, as the nine numbers of a matrix: `flat` are the four
 * corners from `tabPoints`, projected.
 */
export function notePlace(
  tab: Pick<BookTab, 'side' | 'long' | 'out' | 'skip'>,
  flat: number[],
): number[] {
  'worklet';
  const cut = noteCut(tab);
  // Along the edge, and out from it, for one point of the note.
  const [ax, ay] = [
    (flat[4] - flat[0]) / tab.long,
    (flat[5] - flat[1]) / tab.long,
  ];
  const [ox, oy] = [
    (flat[2] - flat[0]) / tab.out,
    (flat[3] - flat[1]) / tab.out,
  ];
  const across = tab.side === 'right';
  const up = tab.side === 'top' ? -1 : 1;
  const [xx, xy] = across ? [ox, oy] : [ax, ay];
  const [yx, yy] = across ? [ax, ay] : [ox * up, oy * up];
  // The note's own point that is at the first corner.
  const [x, y] = [cut.x, tab.side === 'top' ? cut.height : cut.y];
  return [
    xx,
    yx,
    flat[0] - xx * x - yx * y,
    xy,
    yy,
    flat[1] - xy * x - yy * y,
    0,
    0,
    1,
  ];
}

/**
 * What sticks out of a book, from the back to the front, so a nearer one is drawn over a deeper. A
 * book whose length isn't known has its pages spread evenly.
 */
export function bookTabs(
  pages: readonly Pick<OwnPage, 'id' | 'page' | 'stuck'>[],
  totalPages: number,
): BookTab[] {
  const numbers = [...new Set(pages.map(p => p.page))].sort((a, b) => a - b);
  const depthOf = (page: number) => {
    const at =
      totalPages > 0
        ? page / totalPages
        : (numbers.indexOf(page) + 1) / (numbers.length + 1);
    return Math.max(SHALLOW, Math.min(1 - SHALLOW, at));
  };
  return pages
    .flatMap(page =>
      page.stuck.flatMap((stuck): BookTab[] => {
        if ('x' in stuck)
          return noteEdges(stuck).map(edge => ({
            pageId: page.id,
            id: stuck.id,
            item: stuck.item,
            ...edge,
            depth: depthOf(page.page),
          }));
        const { width, height, out } = STUCK_SIZE[stuck.item.kind];
        const long = stuck.item.kind === 'tab' ? height : width;
        const grip = gripOf(stuck);
        return [
          {
            pageId: page.id,
            id: stuck.id,
            item: stuck.item,
            side: stuck.side,
            start: (stuck.side === 'right' ? grip.y : grip.x) - long / 2,
            long,
            out,
            depth: depthOf(page.page),
            skip: 0,
          },
        ];
      }),
    )
    .sort((a, b) => b.depth - a.depth);
}

/**
 * Where a tab is on the book: the four corners of what sticks out, along its edge and then outward,
 * as a grid of one cell. `block` are the page edges, from `blockPoints`.
 */
export function tabPoints(
  model: BookModel,
  block: number[],
  tab: Pick<BookTab, 'side' | 'start' | 'long' | 'out' | 'depth'>,
): number[] {
  'worklet';
  const { cols, rows } = model.block;
  const { cols: across, rows: up } = model.face;
  const { side, start, long, out, depth } = tab;
  // Layer 0 is the back's.
  const layer = Math.round((1 - depth) * cols) * (rows + 1);
  const points: number[] = [];
  const edge = side === 'right' ? LEAF.height : LEAF.width;
  for (const place of [start, start + long]) {
    // A note at a corner goes straight on past the end of its edge.
    const on = Math.max(0, Math.min(edge, place));
    const past = place - on;
    const at = on / edge;
    // The page edges run along the foot, up the fore edge and back along the top.
    const row =
      side === 'right'
        ? across + up * (1 - at)
        : side === 'bottom'
        ? across * at
        : rows - across * at;
    const first = Math.max(0, Math.min(rows - 1, Math.floor(row)));
    const part = row - first;
    const [x, y, z] = [0, 1, 2].map(n => {
      const a = block[(layer + first) * 3 + n];
      const b = block[(layer + first + 1) * 3 + n];
      return a + (b - a) * part + (side === 'right' && n === 1 ? past : 0);
    });
    points.push(x, y, z);
    points.push(
      side === 'right' ? x + out : x,
      side === 'right' ? y : side === 'top' ? y - out : y + out,
      z,
    );
  }
  return points;
}

/** Whether you see the page edges on this side: what sticks out of them is then before the book, else behind it. */
export function edgeShows(side: Side, pose: BookPose): boolean {
  'worklet';
  const rad = Math.PI / 180;
  const [ca, sa] = [Math.cos(pose.turn * rad), Math.sin(pose.turn * rad)];
  const [ct, st] = [Math.cos(pose.tilt * rad), Math.sin(pose.tilt * rad)];
  const eye = BOOK.eye / pose.scale;
  if (side === 'right') {
    // Its middle, `half` from the middle of the book, and the way it faces.
    const half = (BOOK.width / 2) * (pose.wide ?? 1);
    const [x, back] = [ca, -sa];
    return x * -(half * x) + back * ct * (eye - half * back * ct) > 0;
  }
  const y = side === 'top' ? -1 : 1;
  const half = BOOK.height / 2;
  return y * ct * -(half * y * ct) + -y * st * (eye + half * y * st) > 0;
}

/** A tab beside a flat cover: a cover of `width` × `height`, and points from its top left. */
export interface FlatTab {
  key: string;
  item: BookTab['item'];
  side: Side;
  left: number;
  top: number;
  width: number;
  height: number;
  /** Of a note, the part of its outline that is there: x, y, width and height, from 0 to 1. */
  view: readonly [number, number, number, number] | null;
}

/** How much of each is under the cover. */
const UNDER = 20;

/** Where the tabs are round the flat cover on Shelf, starting under it. The deepest comes first. */
export function flatTabs(
  tabs: readonly BookTab[],
  cover: { width: number; height: number },
): FlatTab[] {
  const [sx, sy] = [cover.width / BOOK.width, cover.height / BOOK.height];
  const top = (BOOK.height - LEAF.height) / 2;
  return tabs.map(tab => {
    const { side, start, long, out } = tab;
    const at =
      side === 'right'
        ? { left: 0, top: top + start, width: LEAF.width + out, height: long }
        : side === 'top'
        ? { left: start, top: top - out, width: long, height: out + UNDER }
        : {
            left: start,
            top: top + LEAF.height - UNDER,
            width: long,
            height: out + UNDER,
          };
    // Only its end is seen, so one on the fore edge needs no more than that under the cover.
    if (side === 'right') {
      at.left = LEAF.width - UNDER;
      at.width = out + UNDER;
    }
    const cut = tab.item.kind === 'note' ? noteCut(tab) : null;
    const note = STUCK_SIZE.note;
    return {
      key: `${tab.pageId} ${tab.id} ${side}`,
      item: tab.item,
      side,
      left: at.left * sx,
      top: at.top * sy,
      width: at.width * sx,
      height: at.height * sy,
      view: cut && [
        (side === 'right' ? cut.x - UNDER : cut.x) / note.width,
        (side === 'bottom' ? cut.y - UNDER : cut.y) / note.height,
        at.width / note.width,
        at.height / note.height,
      ],
    };
  });
}
