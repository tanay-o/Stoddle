// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Log reading disc's maths (1.0.0). The disc is a wide wheel at the bottom of the page with
 * only its top showing; a ring turns one stop (a page, a minute) for every `stepPx` the thumb
 * moves, up to the dead zone. Held further out, it keeps turning on its own, faster the further
 * out the thumb is, until the thumb comes back inside the dead zone: a shuttle. Every function is
 * a worklet, so the disc runs it on the UI thread while the thumb moves.
 */

/** How a step feels under the thumb: a firm knock at the ends, a stronger tick every ten. */
export type StepFeel = 'page' | 'ten' | 'edge';

export const DISC = {
  /** Points of thumb travel per stop, inside the dead zone. */
  stepPx: 12,
  /** How far the thumb moves before the disc starts turning on its own. */
  deadZone: 36,
  /** Where the shuttle reaches its top speed. */
  fullAt: 196,
  /** Stops a second just past the dead zone, and at the top. */
  minRate: 2,
  maxRate: 40,
  /** A ring can't be grabbed this close to a screen edge (Android's gesture Back). */
  edgeGutter: 24,
  /** The rows of the slice, top down, before the safe area: two rings apart, then the buttons. */
  rows: { pages: 40, gap: 6, minutes: 34, lift: 8, gems: 66 },
  /**
   * How far past each screen edge a ring's marks are drawn, so a turn never shows a bare end: as
   * far as `ROLL.degrees` turns a ring on the widest phone.
   */
  markSpill: 130,
  /** The button row's middle slot, for the hub and its caption. */
  hubSlot: 96,
  /** The button row's room at each screen edge. */
  gemsPad: 8,
} as const;

/** A dial rolling in from the bottom of the screen: how far it turns, and the ticks felt. */
export const ROLL = { degrees: 12, ticks: 5 } as const;

/**
 * When each tick of a dial's roll is felt, in ms: each one the same turn apart, so they follow its
 * easing. Coming in it slows down (a cubic), going out it speeds up (a square), as `ui/motion`.
 */
export function rollTicks(ms: number, coming: boolean): number[] {
  return Array.from({ length: ROLL.ticks }, (_, i) => {
    const turned = (i + 1) / (ROLL.ticks + 1);
    const at = coming ? 1 - Math.cbrt(1 - turned) : Math.sqrt(turned);
    return Math.round(at * ms);
  });
}

/** Above this rate, single page ticks are dropped. */
const FAST_RATE = 12;
/** The least time between two page ticks. */
const TICK_GAP_MS = 40;

function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

/** The stops a drag of `dx` turns the ring, following the thumb inside the dead zone. */
export function followStops(dx: number): number {
  'worklet';
  return Math.trunc(clamp(dx, -DISC.deadZone, DISC.deadZone) / DISC.stepPx);
}

/** Stops a second the ring keeps turning with the thumb held `dx` out; signed, 0 inside the dead zone. */
export function shuttleRate(dx: number): number {
  'worklet';
  const out = Math.abs(dx);
  if (out <= DISC.deadZone) return 0;
  const t = clamp((out - DISC.deadZone) / (DISC.fullAt - DISC.deadZone), 0, 1);
  const rate = DISC.minRate + (DISC.maxRate - DISC.minRate) * t * t;
  return dx < 0 ? -rate : rate;
}

export function clampStop(value: number, min: number, max: number): number {
  'worklet';
  return clamp(value, min, max);
}

export function stepFeel(value: number, min: number, max: number): StepFeel {
  'worklet';
  if (value <= min || value >= max) return 'edge';
  return value % 10 === 0 ? 'ten' : 'page';
}

/** Whether a step's haptic plays: ends and tens always, single pages only when slow and spaced. */
export function hapticAllowed(
  feel: StepFeel,
  rate: number,
  lastAt: number,
  now: number,
): boolean {
  'worklet';
  if (feel !== 'page') return true;
  return Math.abs(rate) < FAST_RATE && now - lastAt >= TICK_GAP_MS;
}

/** The slice's height with the safe area under it: about 22% of a 6.1-inch iPhone, never over a quarter. */
export function discBand(screenHeight: number, bottomInset: number): number {
  'worklet';
  const { pages, gap, minutes, lift, gems } = DISC.rows;
  return Math.min(
    Math.round(screenHeight * 0.25),
    pages + gap + minutes + lift + gems + Math.max(bottomInset, 8),
  );
}

/** The scanner's dial: the page ring with one row of buttons under its curve, then the safe area. */
export function pageDialHeight(
  screenWidth: number,
  bottomInset: number,
): { ring: number; whole: number } {
  const { pages } = DISC.rows;
  const ring = Math.ceil(
    pages + arcDrop(screenWidth / 2, discRadius(screenWidth) - pages),
  );
  return {
    ring,
    whole: ring + PAGE_DIAL.gap + PAGE_DIAL.button + Math.max(bottomInset, 16),
  };
}
/** The room over the scanner dial's buttons, and their height. */
export const PAGE_DIAL = { gap: 8, button: 50 } as const;

/** The disc's radius: much wider than the screen, so only a gentle arc shows. */
export function discRadius(screenWidth: number): number {
  'worklet';
  return Math.round(screenWidth * 1.6);
}

/** How far a circle of `radius` has fallen from its top, `dx` to either side of the middle. */
export function arcDrop(dx: number, radius: number): number {
  'worklet';
  return radius - Math.sqrt(radius * radius - dx * dx);
}

/**
 * The strip a ring's ticks and numbers are drawn in: only what the screen can show of a rim of
 * radius `r` whose row is `height` tall, never the whole circle (Android draws it as a bitmap).
 * `left` and `top` place it in the rim's own square of side `2r`; `reach` is the stops it holds
 * either side of the middle.
 */
export function rimStrip(screenWidth: number, r: number, height: number) {
  'worklet';
  const width = screenWidth + 2 * DISC.markSpill;
  return {
    width,
    height: Math.ceil(arcDrop(width / 2, r) + height),
    left: r - width / 2,
    top: -height / 2,
    reach: Math.ceil(width / 2 / DISC.stepPx),
  };
}

/**
 * The mark `k` stops from the middle, in its strip: the tick from the rim's outer edge in by
 * `tick`, the middle of its number, and how far both are turned. Higher stops sit to the left,
 * so a drag to the right, which goes forward, carries the numbers with the thumb.
 */
export function rimMark(
  k: number,
  tick: number,
  r: number,
  height: number,
  strip: { width: number },
) {
  'worklet';
  const turn = -(k * DISC.stepPx) / r;
  const at = (radius: number) => ({
    x: strip.width / 2 + radius * Math.sin(turn),
    y: height / 2 + r - radius * Math.cos(turn),
  });
  const outer = at(r + height / 2);
  const inner = at(r + height / 2 - tick);
  const label = at(r);
  return {
    x1: outer.x,
    y1: outer.y,
    x2: inner.x,
    y2: inner.y,
    labelX: label.x,
    labelY: label.y,
    degrees: (turn * 180) / Math.PI,
  };
}

/**
 * The button row's four side slots, two each side of the hub's: their width, and how far the
 * middles of the inner and outer ones are from the screen's middle.
 */
export function discSideSlots(screenWidth: number) {
  'worklet';
  const slot = (screenWidth - 2 * DISC.gemsPad - DISC.hubSlot) / 4;
  return {
    slot,
    inner: DISC.hubSlot / 2 + slot / 2,
    outer: DISC.hubSlot / 2 + slot * 1.5,
  };
}

/** Where the disc's clip sits while it grows (`g` 0 to 1) out of the nav dial, inside the page. */
export interface DiscGrowFrame {
  left: number;
  bottom: number;
  width: number;
  height: number;
  borderRadius: number;
  opacity: number;
  /** Moves the disc inside the clip back, so it stays still while the clip opens over it. */
  heldLeft: number;
  heldBottom: number;
}

/**
 * Closed, the clip is the dial's circle at the dial's place on the screen; open, it is the whole
 * slice. `shift` is how far the page itself is moved down just now, which the closed circle undoes
 * so it starts and ends on the dial however the page slides. With Reduce Motion the slice only fades.
 */
export function discGrowFrame(
  g: number,
  at: {
    width: number;
    band: number;
    dial: number;
    fromBottom: number;
    shift: number;
    reduced: boolean;
  },
): DiscGrowFrame {
  'worklet';
  const { width, band, dial, fromBottom, shift, reduced } = at;
  if (reduced)
    return {
      left: 0,
      bottom: 0,
      width,
      height: band,
      borderRadius: 0,
      opacity: g,
      heldLeft: 0,
      heldBottom: 0,
    };
  const left = ((width - dial) / 2) * (1 - g);
  const bottom = (fromBottom + shift) * (1 - g);
  return {
    left,
    bottom,
    width: dial + (width - dial) * g,
    height: dial + (band - dial) * g,
    borderRadius: (dial / 2) * (1 - g),
    opacity: 1,
    heldLeft: -left,
    heldBottom: -bottom,
  };
}
