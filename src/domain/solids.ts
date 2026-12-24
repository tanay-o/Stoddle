// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Bent sheets in 3D, for the packages things to stick on come in (1.2, F24). A thing has a place
 * inside another thing's place, so a snap follows its flap and the flap its pouch. `book3d` has the
 * book's own shape; `facing` there serves both.
 *
 * Lengths are points: x to the right, y down, z toward the reader. Angles are in radians. What runs
 * for every frame is a worklet, and helpers come before their callers.
 */
import type { Grid } from './book3d';

/** The eye's distance. */
export const EYE = 620;
/** Where the light comes from, one long: up, to the left, and toward the reader. */
const LAMP = [-0.3599, -0.4799, 0.7999] as const;

/** Where a thing is, and how it is turned and sized: a 3 × 3 matrix by rows, then a move. */
export interface Place {
  turn: readonly number[];
  move: readonly number[];
}

/** Turned about its middle: first rolled, then tipped (`tilt`), then turned about the upright. */
export function placed(
  x: number,
  y: number,
  z = 0,
  tilt = 0,
  turn = 0,
  roll = 0,
  scale = 1,
): Place {
  'worklet';
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const cu = Math.cos(turn);
  const su = Math.sin(turn);
  const cr = Math.cos(roll) * scale;
  const sr = Math.sin(roll) * scale;
  return {
    turn: [
      cu * cr + su * st * sr,
      su * st * cr - cu * sr,
      su * ct * scale,
      ct * sr,
      ct * cr,
      -st * scale,
      cu * st * sr - su * cr,
      su * sr + cu * st * cr,
      cu * ct * scale,
    ],
    move: [x, y, z],
  };
}

/** Where a point of the thing at `p` is. */
export function pointAt(p: Place, x: number, y: number, z: number): number[] {
  'worklet';
  const { turn: r, move: t } = p;
  return [
    r[0] * x + r[1] * y + r[2] * z + t[0],
    r[3] * x + r[4] * y + r[5] * z + t[1],
    r[6] * x + r[7] * y + r[8] * z + t[2],
  ];
}

/** The place of something that lies at `b` inside the thing at `a`. */
export function within(a: Place, b: Place): Place {
  'worklet';
  const turn: number[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      turn.push(
        a.turn[i * 3] * b.turn[j] +
          a.turn[i * 3 + 1] * b.turn[3 + j] +
          a.turn[i * 3 + 2] * b.turn[6 + j],
      );
  return { turn, move: pointAt(a, b.move[0], b.move[1], b.move[2]) };
}

/** Where a point is on the canvas, from its middle. Nearer things are larger. */
export function onCanvas(point: readonly number[]): { x: number; y: number } {
  'worklet';
  const near = EYE / (EYE - point[2]);
  return { x: point[0] * near, y: point[1] * near };
}

const unit = (x: number, y: number, z: number) => {
  'worklet';
  const long = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / long, y / long, z / long];
};

/** Which way a thing faces, always toward the reader, then its own right and down: 9 numbers. */
export function facingOf({ turn: r }: Place): number[] {
  'worklet';
  const out = unit(r[2], r[5], r[8]);
  const side = out[2] < 0 ? -1 : 1;
  return [
    out[0] * side,
    out[1] * side,
    out[2] * side,
    ...unit(r[0], r[3], r[6]),
    ...unit(r[1], r[4], r[7]),
  ];
}

/**
 * A flap folded by `angle` over a bend `round` long: how far up and out the point `along` it is.
 * 0 stands upright, half a turn lies flat in front of what it hangs on.
 */
export function folded(along: number, angle: number, round: number) {
  'worklet';
  if (angle < 0.001) return { up: along, out: 0 };
  const turned = (angle * Math.min(along, round)) / round;
  const r = round / angle;
  const past = Math.max(0, along - round);
  return {
    up: r * Math.sin(turned) + past * Math.cos(angle),
    out: r * (1 - Math.cos(turned)) + past * Math.sin(angle),
  };
}

/** How lit each point of a sheet is, 0 to 1; both its sides are lit alike. */
export function lit(points: number[], { cols, rows }: Grid): number[] {
  'worklet';
  const down = rows + 1;
  const light: number[] = [];
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      const l = (Math.max(0, i - 1) * down + j) * 3;
      const r = (Math.min(cols, i + 1) * down + j) * 3;
      const t = (i * down + Math.max(0, j - 1)) * 3;
      const b = (i * down + Math.min(rows, j + 1)) * 3;
      const ux = points[r] - points[l];
      const uy = points[r + 1] - points[l + 1];
      const uz = points[r + 2] - points[l + 2];
      const vx = points[b] - points[t];
      const vy = points[b + 1] - points[t + 1];
      const vz = points[b + 2] - points[t + 2];
      const n = unit(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const side = n[2] < 0 ? -1 : 1;
      const toLamp = side * (n[0] * LAMP[0] + n[1] * LAMP[1] + n[2] * LAMP[2]);
      light.push(Math.min(1, 0.6 + 0.5 * Math.max(0, toLamp)));
    }
  return light;
}
