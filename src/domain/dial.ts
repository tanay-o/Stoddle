// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The nav dial's geometry. Angles are in degrees with 0 to the right, 90 straight up and 180 to
 * the left. Offsets are in screen points from the dial's centre, so y grows downward. Each function
 * is a worklet, so the dial runs it on the UI thread while the thumb moves.
 */

import { DURATION, exitMs } from './motionValues';

/** The angles of `count` options spread evenly over `spread` degrees, centred straight up, left to right. */
export function optionAngles(count: number, spread: number): number[] {
  'worklet';
  if (count <= 1) return [90];
  const step = spread / (count - 1);
  const first = 90 + spread / 2;
  return Array.from({ length: count }, (_, i) => first - i * step);
}

/** The thumb's angle around the centre, from -180 to 180. */
export function thumbAngle(dx: number, dy: number): number {
  'worklet';
  // `0 - dy`, not `-dy`: with dy at 0, -dy is -0, and atan2(-0, -1) is -180 rather than 180.
  return (Math.atan2(0 - dy, dx) * 180) / Math.PI;
}

/** The thumb's angle held to the top half: a thumb below the button counts as the nearer side. */
function topAngle(dx: number, dy: number): number {
  'worklet';
  const angle = thumbAngle(dx, dy);
  if (angle >= 0) return angle;
  return dx < 0 ? 180 : 0;
}

/** The option the thumb points at, or -1 inside the dead zone, where lifting cancels. */
export function pick(
  dx: number,
  dy: number,
  deadZone: number,
  angles: readonly number[],
): number {
  'worklet';
  if (Math.hypot(dx, dy) < deadZone) return -1;
  const angle = topAngle(dx, dy);
  let best = -1;
  let bestGap = Infinity;
  for (let i = 0; i < angles.length; i++) {
    const gap = Math.abs(angles[i] - angle);
    if (gap < bestGap) {
      best = i;
      bestGap = gap;
    }
  }
  return best;
}

/** The pointer's turn, clockwise from straight up, to face an option at `angle`. */
export function rotationFor(angle: number): number {
  'worklet';
  return 90 - angle;
}

/** The pointer's turn as it follows the thumb, from -90 (left) to 90 (right). */
export function pointerRotation(dx: number, dy: number): number {
  'worklet';
  return rotationFor(topAngle(dx, dy));
}

/** Where an option at `angle` sits on an arc of `radius`, from the dial's centre. */
export function optionOffset(
  angle: number,
  radius: number,
): { x: number; y: number } {
  'worklet';
  const rad = (angle * Math.PI) / 180;
  return { x: radius * Math.cos(rad), y: -radius * Math.sin(rad) };
}

/**
 * How far along its path from the dial to its place an option is, given the fan's opening
 * `progress` (0 shut, 1 open). Each option leaves `stagger` later than the one before, and all of
 * them land together at 1. Past 1 (a spring's overshoot) it carries on, so the options overshoot too.
 */
export function optionTravel(
  progress: number,
  index: number,
  stagger: number,
): number {
  'worklet';
  const start = Math.min(index * stagger, 0.9);
  return Math.max(0, (progress - start) / (1 - start));
}

/**
 * When the launch intro does each thing, in milliseconds from the start. It is quick and stays in
 * place: the dial and its ribbon never leave, the half-page fades in at full size as the gems fan
 * straight out of the dial, they rest for a moment, then fold straight back as the half-page fades.
 */
export interface IntroSteps {
  /** How long the half-page takes to fade in, and out again. */
  fadeFor: number;
  /** The gems fan out of the dial. */
  fanAt: number;
  /** The gems fold back into the dial and the half-page fades. */
  foldAt: number;
  /** How long the fold takes. */
  foldFor: number;
  /** All done: the dial is at rest. */
  doneAt: number;
}

/** The fan takes about this long to land after it starts opening. */
const FAN_LANDS = 350;

export const INTRO: IntroSteps = (() => {
  const fadeFor = DURATION.quick;
  const fanAt = 0;
  /** The gems rest for a moment once they've landed. */
  const foldAt = fanAt + FAN_LANDS + 600;
  const foldFor = exitMs(DURATION.standard);
  return { fadeFor, fanAt, foldAt, foldFor, doneAt: foldAt + foldFor };
})();

/** The five-tab fan spreads over 150 degrees; fewer gems keep the same gap between them. */
const GAP = 37.5;

/** How many degrees a fan of `count` gems spreads over, centred straight up. */
export function spreadFor(count: number): number {
  'worklet';
  return Math.max(0, count - 1) * GAP;
}

/** How far a sideways flick on the centre button must travel, in points. */
export const FLICK_DX = 24;
/** How fast it must be going when the thumb lifts, in points per second. */
export const FLICK_VX = 250;
/** How much more sideways than up or down it must be. */
const FLICK_DOMINANCE = 1.5;

/**
 * A short sideways flick on the closed dial: 1 to the next gem on the right, -1 to the one on the
 * left, 0 when it was too short, too slow, too vertical, or slowing the other way.
 */
export function flickStep(dx: number, dy: number, vx: number): -1 | 0 | 1 {
  'worklet';
  if (Math.abs(dx) < FLICK_DX) return 0;
  if (Math.abs(dx) < FLICK_DOMINANCE * Math.abs(dy)) return 0;
  if (Math.abs(vx) < FLICK_VX || Math.sign(vx) !== Math.sign(dx)) return 0;
  return dx > 0 ? 1 : -1;
}

/** The button's slight lean while a flick is under way, in degrees, at most `max` either way. */
export function flickTilt(dx: number, max: number): number {
  'worklet';
  const lean = (dx / (FLICK_DX * 2)) * max;
  return Math.max(-max, Math.min(max, lean));
}

/**
 * A screen's own gems, the secondary nav (0.15.0). At rest they sit round the dial a little nearer
 * its centre than the tabs do, and fade after `REST_MS`. While the dial is held or open they sit on
 * an outer ring above the tabs, but only once a tab's gem has been held for `SUB_GEM_HOLD_MS`.
 */
export const REST_RADIUS = 88;
export const REST_MS = 5000;
/** Holding a tab's gem this long in the open fan brings out its sub-gems on the outer ring. */
export const SUB_GEM_HOLD_MS = 330;

/**
 * Scrolling shows and hides a screen's gems, as Safari's toolbar does: scrolling down the page
 * hides them, scrolling back up (or arriving at the top) shows them again for another rest. Small
 * jitters don't count: the scroll must travel `SCROLL_STEP` points one way first. Each further
 * `SCROLL_STEP` up shows them again, so gems that faded on the way up come back.
 */
export const SCROLL_STEP = 24;
/** Within this much of the top the gems always come back. */
export const SCROLL_TOP = 8;

export interface ScrollGems {
  /** Where the scroll last turned, or last gave a signal. */
  from: number;
  /** The last signal given, so one long scroll down hides them once. */
  last: 'show' | 'hide' | null;
}

export const SCROLL_START: ScrollGems = { from: 0, last: null };

/** The next scroll state at offset `y`, and whether the gems should now show or hide. */
export function scrollGemsStep(
  state: ScrollGems,
  y: number,
): { state: ScrollGems; signal: 'show' | 'hide' | null } {
  if (y <= SCROLL_TOP) {
    // Arriving at the top shows them; sitting or bouncing there doesn't repeat it.
    const arriving = state.from > SCROLL_TOP;
    return {
      state: { from: Math.max(0, y), last: arriving ? 'show' : state.last },
      signal: arriving && state.last !== null ? 'show' : null,
    };
  }
  const moved = y - state.from;
  if (moved >= SCROLL_STEP) {
    return {
      state: { from: y, last: 'hide' },
      signal: state.last === 'hide' ? null : 'hide',
    };
  }
  if (moved <= -SCROLL_STEP) {
    return { state: { from: y, last: 'show' }, signal: 'show' };
  }
  // Keep `from` at the far point of a run down, so turning round is measured from there.
  const from = state.last === 'hide' ? Math.max(state.from, y) : state.from;
  return { state: { from, last: state.last }, signal: null };
}

/** Picks on the outer ring come back as `OUTER + index`, so one number says which ring and gem. */
export const OUTER = 100;

/** The tabs' ring, whose gap between gems along the arc every ring keeps. */
const TAB_RADIUS = 112;
/** No ring spreads wider than the five tabs, so none wraps below the dial. */
const MAX_SPREAD = 150;

/** How many degrees `count` gems spread over on a ring of `radius`, keeping the tabs' gap. */
export function spreadAt(count: number, radius: number): number {
  'worklet';
  if (count <= 1 || radius <= 0) return 0;
  return Math.min(MAX_SPREAD, (spreadFor(count) * TAB_RADIUS) / radius);
}

/**
 * The angles of `count` gems over `spread` degrees round `centre`, left to right, moved along so
 * none comes nearer than `edge` degrees to either side. A ring too wide to move stays straight up.
 */
export function ringAngles(
  count: number,
  spread: number,
  centre: number,
  edge: number,
): number[] {
  'worklet';
  if (count <= 0) return [];
  const low = edge + spread / 2;
  const high = 180 - edge - spread / 2;
  const at = low > high ? 90 : Math.min(high, Math.max(low, centre));
  return optionAngles(count, spread).map(angle => angle - 90 + at);
}

/** The angle from the side at which a gem on a ring of `radius` is `maxX` points out sideways. */
export function ringEdge(radius: number, maxX: number): number {
  'worklet';
  if (radius <= 0 || maxX >= radius) return 0;
  return (Math.acos(Math.max(0, maxX) / radius) * 180) / Math.PI;
}

/**
 * What a held thumb points at with two rings: -1 in the dead zone, a tab's index inside `split`
 * points from the centre, and `OUTER + index` beyond it on the outer ring (when it has gems).
 */
export function pickRings(
  dx: number,
  dy: number,
  deadZone: number,
  split: number,
  inner: readonly number[],
  outer: readonly number[],
): number {
  'worklet';
  if (outer.length === 0 || Math.hypot(dx, dy) < split) {
    return pick(dx, dy, deadZone, inner);
  }
  return OUTER + pick(dx, dy, 0, outer);
}

/** One track: the hairline arc behind a ring of gems. */
export interface TrackArc {
  /** How far each way from its middle it runs, in degrees. */
  half: number;
  /** The same, in points along the arc. */
  length: number;
  /**
   * Where its fade starts, from 0 (the middle) to 1 (the tip), along the straight line between the
   * two, which is the line a gradient runs on.
   */
  solid: number;
}

/**
 * The track for gems over `spread` degrees on a ring of `radius`. It runs at full strength to the
 * outer edge of each end gem's disc (`disc` points past its centre), so every gem sits on one
 * unbroken line, then fades away over `tail` points.
 */
export function trackArc(
  spread: number,
  radius: number,
  disc: number,
  tail: number,
): TrackArc {
  const solidAngle = (spread / 2) * (Math.PI / 180) + disc / radius;
  const angle = solidAngle + tail / radius;
  return {
    half: (angle * 180) / Math.PI,
    length: radius * angle,
    // The point at `solidAngle` dropped onto the chord from the middle to the tip.
    solid:
      (Math.sin(solidAngle / 2) * Math.cos((angle - solidAngle) / 2)) /
      Math.sin(angle / 2),
  };
}

/**
 * The dash offset that centres a lit stretch, `stretch` points long, under the gem at `angle`, on
 * an arc `length` points long that starts at the angle `from`. The dash pattern is
 * `[stretch, length * 2]`; the offset is kept positive by counting back from one whole pattern.
 */
export function litDashOffset(
  from: number,
  angle: number,
  radius: number,
  stretch: number,
  length: number,
): number {
  'worklet';
  const along = (radius * (from - angle) * Math.PI) / 180;
  return stretch + length * 2 - (along - stretch / 2);
}
