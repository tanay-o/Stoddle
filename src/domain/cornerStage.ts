// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where things are while the corners of a photographed book are placed (1.2, F27): the photo, a
 * handle just outside each corner so a finger never covers it, and a row of four small squares,
 * each its corner close up. It is worked out for every frame of a drag, so these are worklets.
 */
import { moveCorner } from './bookCorners';
import type { Quad } from './bookCorners';

/** How many times larger the picture is in a small square than on the photo. */
export const CLOSE_UP = 4;
export const HANDLE = { radius: 13, out: 19, reach: 44 } as const;
const GAP = 8;
/** The most a small square grows to, on a wide phone. */
const SQUARE = 92;

export interface Stage {
  width: number;
  photo: { x: number; y: number; width: number; height: number };
  squares: { x: number; y: number; size: number }[];
}
export interface Grab {
  corner: number;
  /** Held in its small square, where it moves slowly. */
  square: boolean;
}

export function cornerStage(
  width: number,
  height: number,
  photoWidth: number,
  photoHeight: number,
): Stage {
  const size = Math.max(1, Math.min(SQUARE, (width - 3 * GAP) / 4));
  const gap = (width - 4 * size) / 3;
  const tall = Math.max(1, height - size - GAP);
  const scale = Math.min(width / photoWidth, tall / photoHeight);
  const shown = { width: photoWidth * scale, height: photoHeight * scale };
  return {
    width,
    photo: {
      x: (width - shown.width) / 2,
      y: (tall - shown.height) / 2,
      ...shown,
    },
    squares: [0, 1, 2, 3].map(i => ({
      x: i * (size + gap),
      y: height - size,
      size,
    })),
  };
}

/** Where a corner is on the stage. */
export function cornerAt(
  quad: Quad,
  corner: number,
  stage: Stage,
): { x: number; y: number } {
  'worklet';
  return {
    x: stage.photo.x + quad[corner * 2] * stage.photo.width,
    y: stage.photo.y + quad[corner * 2 + 1] * stage.photo.height,
  };
}

/** The four handles: outside their corners, so they stay apart however thin the spine. */
export function handlesOf(
  quad: Quad,
  stage: Stage,
): { x: number; y: number }[] {
  'worklet';
  const room = HANDLE.radius + 2;
  const foot = stage.squares[0].y - GAP;
  return [0, 1, 2, 3].map(i => {
    const { x, y } = cornerAt(quad, i, stage);
    const outX = i % 3 === 0 ? -HANDLE.out : HANDLE.out;
    const outY = i < 2 ? -HANDLE.out : HANDLE.out;
    return {
      x: Math.max(room, Math.min(stage.width - room, x + outX)),
      y: Math.max(room, Math.min(foot - room, y + outY)),
    };
  });
}

/** What a finger put down here takes hold of. */
export function grabAt(
  x: number,
  y: number,
  quad: Quad,
  stage: Stage,
): Grab | null {
  'worklet';
  for (let i = 0; i < 4; i++) {
    const { x: left, y: top, size } = stage.squares[i];
    if (x >= left && x <= left + size && y >= top && y <= top + size)
      return { corner: i, square: true };
  }
  let near = -1;
  let least: number = HANDLE.reach;
  handlesOf(quad, stage).forEach((handle, i) => {
    const away = Math.hypot(handle.x - x, handle.y - y);
    if (away < least) {
      least = away;
      near = i;
    }
  });
  return near < 0 ? null : { corner: near, square: false };
}

/** The corners after the finger moves by `dx`, `dy` points. */
export function dragCorner(
  quad: Quad,
  grab: Grab,
  dx: number,
  dy: number,
  stage: Stage,
): Quad {
  'worklet';
  // In a square the picture moves under the cross, so the corner goes the other way.
  const times = grab.square ? -1 / CLOSE_UP : 1;
  return moveCorner(
    quad,
    grab.corner,
    (dx * times) / stage.photo.width,
    (dy * times) / stage.photo.height,
  );
}
