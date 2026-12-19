// SPDX-License-Identifier: AGPL-3.0-or-later

/** About how wide one letter of the cover title is, as a share of its font size. */
const LETTER = 0.54;
/** The title never shrinks below this share of its size. */
const SMALLEST = 0.6;

/**
 * How much to shrink a cloth cover's title so its longest word fits on one line, instead of
 * breaking mid-word ("Expectat-ions"). 1 when every word fits.
 */
export function coverTitleScale(
  title: string,
  width: number,
  fontSize: number,
): number {
  const longest = title
    .split(/\s+/)
    .reduce((most, word) => Math.max(most, [...word].length), 0);
  if (longest === 0 || width <= 0 || fontSize <= 0) return 1;
  const needed = longest * LETTER * fontSize;
  if (needed <= width) return 1;
  return Math.max(SMALLEST, width / needed);
}
