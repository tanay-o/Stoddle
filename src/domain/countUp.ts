// SPDX-License-Identifier: AGPL-3.0-or-later
/** A number counting up as a page opens (0.10.0, the Bloom balance): fast at first, then easing in. */
export const COUNT_UP_MS = 500;

/** The whole number shown `elapsedMs` into the count; 0 or less shows at once. */
export function countUp(target: number, elapsedMs: number): number {
  if (target <= 0) return target;
  const t = Math.min(1, Math.max(0, elapsedMs / COUNT_UP_MS));
  const eased = 1 - (1 - t) ** 3;
  return Math.round(target * eased);
}
