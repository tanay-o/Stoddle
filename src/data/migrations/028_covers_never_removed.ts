// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book never goes back to its binding (2026-12-16, user's decision): covers the reader took off
 * on purpose are looked for again, and dressed from any cover the phone holds. `covers_removed`
 * stays, unused.
 */
export const migration028: string[] = ['DELETE FROM covers_removed'];
