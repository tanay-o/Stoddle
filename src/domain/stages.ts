// SPDX-License-Identifier: AGPL-3.0-or-later
/** The stop nearest to `x` on a bar `width` long with `count` stops from end to end. */
export function stageAt(x: number, width: number, count: number): number {
  if (width <= 0 || count < 2) return 0;
  const last = count - 1;
  return Math.max(0, Math.min(last, Math.round((x / width) * last)));
}
