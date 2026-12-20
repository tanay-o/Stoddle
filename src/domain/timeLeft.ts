// SPDX-License-Identifier: AGPL-3.0-or-later
/** How long an import's covers still take (1.1), from how fast the last ones came. Pure. */

/** Covers that must have come before a time is said. */
export const TIME_LEFT_FROM = 4;
/** How many of the latest covers the pace is measured over. */
const RECENT = 12;

/**
 * Milliseconds left for `left` more, from when each one so far finished (oldest first), or null
 * while there is too little to go on. Waiting longer than usual for the next makes it longer.
 */
export function timeLeftMs(
  finishes: readonly number[],
  left: number,
  now: number,
): number | null {
  if (left <= 0) return 0;
  if (finishes.length < TIME_LEFT_FROM) return null;
  const recent = finishes.slice(-RECENT);
  const first = recent[0];
  const gap = (recent[recent.length - 1] - first) / (recent.length - 1);
  return Math.round(left * Math.max(gap, (now - first) / recent.length));
}

/** The time to show next: never a little longer than the last one shown, so it doesn't hop. */
export function steadyTimeLeft(shown: number | null, now: number): number {
  return shown !== null && now > shown && now < shown * 1.4 ? shown : now;
}

/** "30 sec" or "2 min", in round figures. */
export function timeLeftText(ms: number): string {
  const seconds = Math.max(5, Math.ceil(ms / 5000) * 5);
  return seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`;
}
