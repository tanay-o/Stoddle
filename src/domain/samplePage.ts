// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A page as the reader would give it, for the simulators, which have no camera: Pride and Prejudice,
 * out of copyright. Only development builds offer it.
 */
import type { PageLine } from './pageText';

/** Each line, whether it is set in as a paragraph's first, and where it ends (1 is the margin). */
const TEXT: [text: string, first?: boolean, end?: number][] = [
  ['However little known the feelings or views of', true],
  ['such a man may be on his first entering a neigh-'],
  ['bourhood, this truth is so well fixed in the minds'],
  ['of the surrounding families, that he is considered'],
  ['as the rightful property of some one or other of'],
  ['their daughters.', false, 0.35],
  ['“My dear Mr. Bennet,” said his lady to him one', true],
  ['day, “have you heard that Netherfield Park is let'],
  ['at last?”', false, 0.2],
  ['Mr. Bennet replied that he had not.', true, 0.75],
  ['“But it is,” returned she; “for Mrs. Long has just', true],
  ['been here, and she told me all about it.”', false, 0.8],
];
const LEFT = 0.15;
const WIDTH = 0.7;
const printed = (text: string, x: number, y: number, width: number) => ({
  text,
  x,
  y,
  width,
  height: 0.02,
  confidence: 1,
});

/** With the book's title at the top and the number at the foot, for the clean-up to take out. */
export const SAMPLE_PAGE: PageLine[] = [
  printed('Pride and Prejudice', 0.38, 0.05, 0.24),
  ...TEXT.map(([text, first = false, end = 1], i) => {
    const inset = first ? 0.03 : 0;
    return printed(text, LEFT + inset, 0.15 + i * 0.045, WIDTH * end - inset);
  }),
  printed('84', 0.48, 0.92, 0.04),
];
