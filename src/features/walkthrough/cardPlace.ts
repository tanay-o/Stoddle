// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a walkthrough card goes: right next to its hole, on the side with room, with a small tail
 * pointing at the hole's centre. Pure layout sums, so they are tested on their own.
 */
import { radius, spacing } from '../../ui/theme';
import type { Rect } from './targets';

/** The card's widest, in points. */
export const CARD_MAX_WIDTH = 320;
/** At Larger Text the card scrolls inside itself past this share of the window. */
export const CARD_MAX_SHARE = 0.6;
/** Below the hole is used whenever this much room is left there. */
export const CARD_MIN_HEIGHT = 160;
/** Between the hole's edge and the card's; the tail sits in it. */
export const CARD_GAP = spacing.row;
/** The tail's square, turned 45°: about 8 pt of it shows past the card's edge. */
export const TAIL_SIZE = 16;

export interface CardPlace {
  side: 'above' | 'below';
  left: number;
  width: number;
  /** Set when the card sits below the hole: its top edge. */
  top?: number;
  /** Set when the card sits above the hole: its bottom edge's distance from the window's bottom. */
  bottom?: number;
  maxHeight: number;
  /** The tail's centre, from the card's left edge. */
  tailX: number;
}

export function cardWidth(windowWidth: number): number {
  return Math.min(CARD_MAX_WIDTH, windowWidth - 2 * spacing.md);
}

/**
 * The part of the hole inside the window, or null when none of it is: a target measured off screen
 * (a page slid out of view, a row below the fold) gets no hole, and its card is centred. Once the
 * Log reading page, put away off screen by the demo, had its tip's card placed beside a hole below
 * the window: the card was off screen too, and the tip held every tap.
 */
export function clipHole(
  hole: Rect | null,
  window: { width: number; height: number },
): Rect | null {
  if (hole === null) return null;
  const left = Math.max(0, hole.x);
  const top = Math.max(0, hole.y);
  const right = Math.min(window.width, hole.x + hole.width);
  const bottom = Math.min(window.height, hole.y + hole.height);
  if (right - left < 1 || bottom - top < 1) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Null when there is no hole on screen, or no room for a card on either side of it (a target that
 * fills the screen, such as empty Events): the card is centred. A placed card is always inside the
 * window.
 */
export function cardPlace(
  target: Rect | null,
  window: { width: number; height: number },
  insets: { top: number; bottom: number },
): CardPlace | null {
  const hole = clipHole(target, window);
  if (hole === null) return null;
  const width = cardWidth(window.width);
  const cap = window.height * CARD_MAX_SHARE;
  const centreX = hole.x + hole.width / 2;
  const left = Math.max(
    spacing.md,
    Math.min(window.width - spacing.md - width, centreX - width / 2),
  );
  const tailX = Math.max(
    radius.lg,
    Math.min(width - radius.lg, centreX - left),
  );
  const holeBottom = hole.y + hole.height;
  const roomBelow =
    window.height - insets.bottom - spacing.md - (holeBottom + CARD_GAP);
  const roomAbove = hole.y - CARD_GAP - (insets.top + spacing.md);
  // Placed beside such a hole, the card would be off screen and its taps out of reach.
  if (Math.max(roomBelow, roomAbove) < CARD_MIN_HEIGHT) return null;
  if (roomBelow >= CARD_MIN_HEIGHT || roomBelow >= roomAbove) {
    return {
      side: 'below',
      left,
      width,
      top: holeBottom + CARD_GAP,
      maxHeight: Math.max(0, Math.min(cap, roomBelow)),
      tailX,
    };
  }
  return {
    side: 'above',
    left,
    width,
    bottom: window.height - hole.y + CARD_GAP,
    maxHeight: Math.max(0, Math.min(cap, roomAbove)),
    tailX,
  };
}
