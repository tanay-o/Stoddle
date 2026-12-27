// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The motion kit's numbers: how long things take and how springs behave. Pure values, so domain
 * timings can read them; `src/ui/motion.ts` adds the curves and the Reduce Motion switch.
 */

export const DURATION = {
  /** Fades, colour changes, small state changes. */
  quick: 150,
  /** Tab cross-fade, scrim, gems in or out. */
  standard: 250,
  /** Cover flights, a sheet growing from a gem, the card flip. */
  emphasized: 450,
} as const;

/** The mist behind the dial gathering again after a scroll (user's choice: slow). */
export const MIST_GATHER_MS = 6000;

/** How long the mist shows green once nearby sync is back after a problem. */
export const MIST_RECOVERED_MS = 1500;

/** The mist's ribbons changing colour. */
export const MIST_TONE_MS = 400;
/** How long the mist takes to rise to the book scanner's box, and to sink back (1.1). */
export const MIST_RISE_MS = 600;

/**
 * The mist rising behind the name on the open dial, and sinking back (1.1, user's choice: slow). A
 * spring that never overshoots: it starts from still, takes about four seconds, and bends towards a
 * new height on the way without starting again.
 */
export const MIST_LIFT_SPRING = {
  mass: 1,
  stiffness: 2.25,
  damping: 3,
} as const;
/** The name fading in on the open dial, and moving when a tab's own gems come out. */
export const READOUT_IN_MS = 600;
export const READOUT_MOVE_MS = 900;

/** Your copy opening to its pages and closing again (1.2), and one page turning. */
export const BOOK_OPENS = { move: 750, cover: 1050, coverAfter: 200 } as const;
export const BOOK_CLOSES = {
  pages: 450,
  cover: 620,
  move: 650,
  moveAfter: 350,
} as const;
export const PAGE_TURN_MS = 620;
/** The old cover coming off by itself, at a tap, and leaving the screen once it is let go (1.2). */
export const PEEL_MS = { whole: 1300, rest: 550 } as const;
/** A package of things to stick opens, or closes (1.2). */
export const PACKAGE_MS = 900;
/** A new note, tab or strip flying in to its page, and a note growing to be written on (1.2). */
export const PIECE_FLIES_MS = 700;
export const NOTE_GROWS_MS = 420;
/** The page being made going to the corner while things are picked, and into its book (1.2). */
export const PAGE_TUCKS_MS = 650;
export const PAGE_LANDS_MS = 800;

/** A new kind's colour coming in from a dial button's rim, and closing to its ring (2026-12-28). */
export const RING_ARRIVES = { comes: 300, settles: 360 } as const;

/** Exits are about 20% shorter than the matching entrance. */
export function exitMs(entranceMs: number): number {
  return Math.round(entranceMs * 0.8);
}

export interface SpringValues {
  mass: number;
  stiffness: number;
  damping: number;
}

export const SPRING = {
  /** Critically damped: gesture releases (shelf snap, carousel, ribbon, tilt return). */
  glide: { mass: 1, stiffness: 220, damping: 2 * Math.sqrt(220) },
  /** A small overshoot, about 1.08: a cover landing in the middle, gems arriving, icon moves. */
  pop: { mass: 1, stiffness: 300, damping: 21.7 },
} as const satisfies Record<string, SpringValues>;

/** The highest point a spring from 0 to 1 reaches (1 means no overshoot). */
export function springPeak({ mass, stiffness, damping }: SpringValues): number {
  let x = 0;
  let v = 0;
  let peak = 0;
  const dt = 1 / 2000;
  for (let t = 0; t < 3; t += dt) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    peak = Math.max(peak, x);
  }
  return peak;
}
