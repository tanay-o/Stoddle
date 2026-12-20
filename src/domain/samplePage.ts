// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A page as the reader would give it, for the simulators, which have no camera: Pride and Prejudice,
 * out of copyright. Only development builds offer it.
 */
import type { PageLine } from './pageText';

const TEXT = [
  'However little known the feelings or views of',
  'such a man may be on his first entering a neigh-',
  'bourhood, this truth is so well fixed in the minds',
  'of the surrounding families, that he is considered',
  'as the rightful property of some one or other of',
  'their daughters.',
  '“My dear Mr. Bennet,” said his lady to him one',
  'day, “have you heard that Netherfield Park is let',
  'at last?”',
  'Mr. Bennet replied that he had not.',
  '“But it is,” returned she; “for Mrs. Long has just',
  'been here, and she told me all about it.”',
];

export const SAMPLE_PAGE: PageLine[] = [...TEXT, '84'].map((text, i) => ({
  text,
  x: text === '84' ? 0.48 : 0.15,
  y: text === '84' ? 0.92 : 0.1 + i * 0.05,
  width: text === '84' ? 0.04 : 0.7,
  height: 0.02,
  confidence: 1,
}));
