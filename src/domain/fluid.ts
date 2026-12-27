// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The neck between two drops of water (2026-12-28): the open dial and the tab you are on. Worked out
 * along the line from the first drop's middle to the second's, so it holds whichever way that runs.
 * Worklets: the shape follows the second drop frame by frame as it springs out and back.
 */

/** The waist at rest, half its width, and the least it gets when a spring pulls it further. */
export const WAIST = 8;
const LEAST = 3;

export interface Neck {
  /** Where it leaves each drop: along the line, and out to either side. */
  from: { at: number; out: number };
  to: { at: number; out: number };
  /** Handles that carry on each drop's own curve, so no corner shows. */
  fromHandle: { at: number; out: number };
  toHandle: { at: number; out: number };
  waist: { at: number; out: number };
  /** How far either side of the waist its handles are, and how much they slope with the skin. */
  level: number;
  lean: number;
}

/** Where it holds each drop at rest, in degrees round from the side facing the other. */
const HOLD = 48;

/**
 * The neck between drops of radius `a` and `b`, `apart` from middle to middle, that come to rest
 * `rest` apart. Close together it is a skin stretched round both; the further, the thinner. Null
 * while one is inside the other. `pull` thins it a little more, or below 0 thickens it.
 */
export function neck(
  a: number,
  b: number,
  apart: number,
  rest: number,
  pull = 0,
): Neck | null {
  'worklet';
  const inside = Math.abs(a - b);
  if (a <= 0 || b <= 0 || apart <= inside + 0.01) return null;
  const stretch = Math.min(1.2, (apart - inside) / (rest - inside));
  const parted = Math.min(1, stretch);
  // The straight line that touches both drops, then further round to the sides that face.
  const skin = Math.acos((a - b) / apart);
  const holdA = skin + ((HOLD * Math.PI) / 180 - skin) * parted;
  const holdB = skin + (((180 - HOLD) * Math.PI) / 180 - skin) * parted;
  const from = { at: a * Math.cos(holdA), out: a * Math.sin(holdA) };
  const to = { at: apart + b * Math.cos(holdB), out: b * Math.sin(holdB) };
  const wide = (from.out + to.out) / 2;
  const waist = Math.max(
    LEAST,
    wide + (WAIST - wide) * stretch - pull * 2.5 * parted,
  );
  const half = (to.at - from.at) / 2;
  const reach = half * 0.42;
  const slope = (to.out - from.out) / (to.at - from.at);
  return {
    from,
    to,
    fromHandle: {
      at: from.at + Math.sin(holdA) * reach,
      out: from.out - Math.cos(holdA) * reach,
    },
    toHandle: {
      at: to.at - Math.sin(holdB) * reach,
      out: to.out + Math.cos(holdB) * reach,
    },
    waist: { at: from.at + half, out: waist },
    level: half * 0.42,
    lean: slope * half * 0.42 * (1 - parted) ** 2,
  };
}

/** A neck is whole from here to 1. Below it, it has parted into two halves that pull back. */
export const JOINS = 0.5;
/** Half the width of the two halves where they touch. */
const TIP = 2.5;

/** One half of a parted neck, along the same line as `Neck`. */
export interface Half {
  start: { at: number; out: number };
  handle: { at: number; out: number };
  /** Where its round nose begins, how wide it is there, and where it ends. */
  nose: { at: number; out: number };
  tip: number;
}

/** The waist of a neck held this firmly: `JOINS` is a thread, 1 is at rest, past 1 it wobbles. */
export function waistAt(n: Neck, link: number): number {
  'worklet';
  const firm = Math.min(1.4, Math.max(0, (link - JOINS) / (1 - JOINS)));
  return TIP + (n.waist.out - TIP) * firm;
}

/**
 * A half reaching for the other: `out` 1 touches it midway, 0 has gone back into its own drop. It
 * keeps its water: the shorter it gets, the rounder.
 */
export function half(n: Neck, side: 'dial' | 'tab', out: number): Half {
  'worklet';
  const dial = side === 'dial';
  const start = dial ? n.from : n.to;
  const handle = dial ? n.fromHandle : n.toHandle;
  const f = Math.min(1, Math.max(0, out));
  const back = 1 - f;
  const wide = TIP + (start.out * 0.75 - TIP) * back ** 0.6;
  // Gone, its tip lies on the drop's line at its hold, well inside its edge.
  const tip = start.at + (n.waist.at - start.at) * f;
  const way = dial ? 1 : -1;
  return {
    start,
    handle: {
      at: start.at + (handle.at - start.at) * f,
      out: start.out + (handle.out - start.out) * f,
    },
    nose: { at: tip - way * wide, out: wide },
    tip,
  };
}
