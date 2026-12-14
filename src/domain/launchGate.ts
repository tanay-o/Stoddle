// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * When the launch layer may go: once the app has opened, the library has loaded and the covers
 * Log shows first have drawn, so nothing pops in late behind the reveal. A cover or a library that
 * never arrives holds the layer for 8 s at most; while it waits, the logo turns slowly
 * (`IDLE_SPIN_DEG_PER_S`), so a slow phone never shows a frozen logo or a missing cover.
 */

/** How long the launch waits for the library and the first covers, from when the app opened. */
export const LAUNCH_COVER_CAP_MS = 8000;

/** How fast the logo turns while the launch waits, in degrees a second. */
export const IDLE_SPIN_DEG_PER_S = 12;

export function launchReady(state: {
  /** The app has opened its storage and knows its look. */
  base: boolean;
  libraryLoaded: boolean;
  /** Covers Log draws first; 0 when it has none to wait for. */
  coversWanted: number;
  coversLoaded: number;
  /** Time since `base` turned true. */
  waitedMs: number;
}): boolean {
  if (!state.base) return false;
  if (state.waitedMs >= LAUNCH_COVER_CAP_MS) return true;
  return state.libraryLoaded && state.coversLoaded >= state.coversWanted;
}
