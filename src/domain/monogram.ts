// SPDX-License-Identifier: AGPL-3.0-or-later
/** A circle's mark on its small round badge: the first letters of its first two words. */
export function monogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word));
  const letters = words
    .slice(0, 2)
    .map(word => [...word.replace(/^[^\p{L}\p{N}]+/u, '')][0] ?? '')
    .join('');
  return letters.toUpperCase() || '·';
}
