// SPDX-License-Identifier: AGPL-3.0-or-later
/** Whether two small copies of pictures (red, green, blue, alpha) show the same cover. */
const ALIKE = 16;

export function alike(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let off = 0;
  for (let k = 0; k < a.length; k++)
    if (k % 4 !== 3) off += Math.abs(a[k]! - b[k]!);
  return off / (a.length * 0.75) <= ALIKE;
}
