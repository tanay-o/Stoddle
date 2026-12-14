// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.12.0: the name, emoji and colour a phone nearby said hello with (Visible nearby), and when.
 * Kept apart from `name`, which comes from circles and friends, and cleared when Visible nearby
 * goes off.
 */
export const migration018: string[] = [
  'ALTER TABLE people ADD COLUMN nearby_name TEXT',
  'ALTER TABLE people ADD COLUMN nearby_symbol TEXT',
  'ALTER TABLE people ADD COLUMN nearby_colour TEXT',
  'ALTER TABLE people ADD COLUMN nearby_at INTEGER',
];
