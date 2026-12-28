// SPDX-License-Identifier: AGPL-3.0-or-later
/** A whole number from `low` to `high`, or null when the text is anything else. */
export function wholeIn(
  text: string,
  low: number,
  high: number,
): number | null {
  const n = Number(text);
  return text.trim() === '' || !Number.isInteger(n) || n < low || n > high
    ? null
    : n;
}
