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

/** A number typed into a wheel, kept within its range; null when nothing was typed. */
export function typedValue(
  text: string,
  min: number,
  max: number,
): number | null {
  const digits = text.replace(/[^0-9]/g, '');
  if (digits === '') return null;
  return Math.max(min, Math.min(max, Number(digits)));
}
