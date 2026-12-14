// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The stops on Log reading's minutes wheel (user's request, 2026-11-21): every 5 minutes from 5 to
 * 90, then every 15 to 2 hours, every 30 to 4 hours, and every hour to 24 hours, the most a session
 * can be. A time from the timer or an older session that falls between stops gets a stop of its
 * own, so it is kept exactly.
 */

export const MAX_SESSION_MINUTES = 24 * 60;

const STOPS: number[] = (() => {
  const stops: number[] = [];
  for (let m = 5; m <= 90; m += 5) stops.push(m);
  for (let m = 105; m <= 120; m += 15) stops.push(m);
  for (let m = 150; m <= 240; m += 30) stops.push(m);
  for (let m = 300; m <= MAX_SESSION_MINUTES; m += 60) stops.push(m);
  return stops;
})();

/** The wheel's stops, with `keep` added in its place when it is a valid time not among them. */
export function minuteOptions(keep?: number): number[] {
  if (
    keep === undefined ||
    !Number.isInteger(keep) ||
    keep < 1 ||
    keep > MAX_SESSION_MINUTES ||
    STOPS.includes(keep)
  )
    return STOPS;
  return [...STOPS, keep].sort((a, b) => a - b);
}

/**
 * Every minute from 0, for the wheel while the timer moves it: to a little past `minutes`, so there
 * is always a next stop to glide to.
 */
export function timerStops(minutes: number): number[] {
  const last = Math.min(MAX_SESSION_MINUTES, Math.max(10, minutes + 5));
  return Array.from({ length: last + 1 }, (_, i) => i);
}

/** "45 min", "1 h 45", "3 h". Up to 90 minutes stay in minutes. */
export function minutesLabel(minutes: number): string {
  if (minutes <= 90) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0
    ? `${hours} h`
    : `${hours} h ${String(rest).padStart(2, '0')}`;
}

