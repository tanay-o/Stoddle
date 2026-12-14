// SPDX-License-Identifier: AGPL-3.0-or-later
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
