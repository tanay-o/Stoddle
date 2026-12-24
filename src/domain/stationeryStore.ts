// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where everything in the stationery store is (1.2, F24): two packages side by side, and what comes
 * out of the open one, in an arc over it. `at` is which one is in front, with parts of one while a
 * finger moves them; `stage` runs from 0, all closed, to 1, one open.
 */
import type { StationeryKind } from './stationery';

/** The stage everything is laid out on, in points; it is scaled to the screen. */
export const STORE = { width: 360, height: 400 } as const;
/** How far a finger moves to bring the next one to the front, in the stage's points. */
export const STEP = { packages: 186, pieces: 74 } as const;
/** Things further from the front than this aren't drawn. */
export const NEAR = 3.6;

const clamp = (x: number) => {
  'worklet';
  return Math.max(0, Math.min(1, x));
};
const smooth = (x: number) => {
  'worklet';
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const between = (a: number, b: number, t: number) => {
  'worklet';
  return a + (b - a) * t;
};

export interface Spot {
  x: number;
  y: number;
  z: number;
  tilt: number;
  turn: number;
  scale: number;
  /** How much of the page's own colour is over it: further things are paler. */
  faded: number;
}
export interface PackageSpot extends Spot {
  /** 0 closed, 1 open. */
  open: number;
  /** How far what is in it has come out. */
  out: number;
}

export function packageSpot(
  i: number,
  at: number,
  stage: number,
  chosen: number,
): PackageSpot {
  'worklet';
  const off = i - at;
  const far = Math.min(1, Math.abs(off));
  const pouch = i === 0;
  // A closed pouch in front stands ajar, so its notes show.
  const ajar = (1 - far) * (pouch ? 0.62 : 0.16);
  const rest = {
    x: off * STEP.packages,
    y: 4 - far * 14,
    z: far * -120,
    tilt: -0.12,
    turn: 0.34 - off * 0.62,
    scale: 1.24,
    faded: far * 0.2,
    open: ajar,
    out: 0,
  };
  if (stage <= 0) return rest;
  const went = smooth(stage * 1.5);
  if (i !== chosen)
    return {
      ...rest,
      y: rest.y + went * 50,
      scale: rest.scale * (1 - went),
    };
  return {
    x: between(rest.x, 0, went),
    y: between(rest.y, pouch ? 122 : 148, went),
    z: between(rest.z, -60, went),
    tilt: between(rest.tilt, -0.6, went),
    turn: between(rest.turn, 0, went),
    scale: between(rest.scale, 1.16, went),
    faded: between(rest.faded, 0, went),
    open: between(rest.open, 1, went),
    out: smooth((stage - 0.3) / 0.65),
  };
}

const SIZE: Record<StationeryKind, number> = {
  note: 1.06,
  tab: 1.25,
  strip: 1.02,
};
const APART: Record<StationeryKind, number> = {
  note: 0.6,
  tab: 0.62,
  strip: 0.44,
};

export function stationerySpot(
  i: number,
  at: number,
  stage: number,
  kind: StationeryKind,
): Spot {
  'worklet';
  const off = i - at;
  const far = Math.abs(off);
  const up = far > NEAR ? 0 : smooth(stage * 1.9 - 0.6 - far * 0.09);
  const angle = off * APART[kind];
  const back = 1 - Math.cos(angle);
  const front = Math.max(0, 1 - far);
  const edge = far > 3 ? Math.max(0, NEAR - far) / (NEAR - 3) : 1;
  return {
    x: Math.sin(angle) * 138 * up,
    y: between(110, -52 - back * 26, up),
    z: -back * 138 * up + front * 22,
    tilt: -0.1,
    turn: 0.12 - angle * 0.5,
    scale:
      (0.25 + 0.75 * up) *
      SIZE[kind] *
      (0.8 + 0.2 * front) *
      edge *
      Math.min(1, up * 8),
    faded: Math.min(0.45, back * 0.3),
  };
}

/** The order to draw in, furthest first: there is no depth buffer. */
export function furthestFirst(spots: readonly { z: number }[]): number[] {
  'worklet';
  return spots
    .map((_, i) => i)
    .sort((a, b) => spots[a].z - spots[b].z || a - b);
}

/** Which one a finger let go at `at` with this speed (ones a second) comes to rest on. */
export function restsOn(at: number, speed: number, count: number): number {
  'worklet';
  return Math.max(0, Math.min(count - 1, Math.round(at + speed * 0.18)));
}

/** Which of the spots a tap is on, nearest the reader first, or -1. */
export function spotTapped(
  spots: readonly Spot[],
  size: { width: number; height: number },
  x: number,
  y: number,
): number {
  'worklet';
  let found = -1;
  for (let i = 0; i < spots.length; i++) {
    const { x: sx, y: sy, z, scale } = spots[i];
    const near = 620 / (620 - z);
    const inside =
      Math.abs(x - sx * near) < (size.width / 2) * scale * near &&
      Math.abs(y - sy * near) < (size.height / 2) * scale * near;
    if (scale > 0.05 && inside && (found < 0 || z > spots[found].z)) found = i;
  }
  return found;
}
