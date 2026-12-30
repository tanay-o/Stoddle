// SPDX-License-Identifier: AGPL-3.0-or-later
/** The bars of a book's barcode (EAN-13), made from its ISBN: the same as on its real back. */
import { toIsbn13 } from './isbn';

const LEFT = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
/** Which of the first six digits are written the other way, by the digit in front of them. */
const TURNED = [
  '000000',
  '001011',
  '001101',
  '001110',
  '010011',
  '011001',
  '011100',
  '010101',
  '010110',
  '011010',
];
const swapped = (bits: string) =>
  [...bits].map(bit => (bit === '1' ? '0' : '1')).join('');
const backwards = (bits: string) => [...bits].reverse().join('');

/** How many bars and gaps wide it is, and the empty room a scanner needs at each side. */
export const EAN_MODULES = 95;
export const EAN_QUIET = 9;

/** `1` for a bar and `0` for a gap, 95 in all; null for anything that isn't an ISBN. */
export function eanBars(isbn: string): string | null {
  const digits = toIsbn13(isbn);
  if (!digits) return null;
  const [first, ...rest] = [...digits].map(Number);
  const left = rest
    .slice(0, 6)
    .map((digit, i) =>
      TURNED[first!]![i] === '1'
        ? backwards(swapped(LEFT[digit]!))
        : LEFT[digit]!,
    );
  const right = rest.slice(6).map(digit => swapped(LEFT[digit]!));
  return `101${left.join('')}01010${right.join('')}101`;
}

/** Where each bar starts and how wide it is, in modules: neighbours are one bar. */
export function eanStripes(bars: string): { at: number; wide: number }[] {
  return [...bars.matchAll(/1+/g)].map(run => ({
    at: run.index!,
    wide: run[0].length,
  }));
}
