// SPDX-License-Identifier: AGPL-3.0-or-later
/** The drawn back of a 3D book (2026-12-30): its barcode and its words. */
import { backWords, cutToFit, sentencesOf } from '../../src/domain/backWords';
import { EAN_MODULES, eanBars, eanStripes } from '../../src/domain/ean13';

describe('the barcode', () => {
  test('follows the standard’s tables, digit by digit', () => {
    // 9 in front: the six digits after it are written L G G L G L, and the last six R.
    expect(eanBars('9780201379624')).toBe(
      [
        '101',
        ...['0111011', '0001001', '0100111', '0010011', '0100111', '0011001'],
        '01010',
        ...['1000010', '1000100', '1110100', '1010000', '1101100', '1011100'],
        '101',
      ].join(''),
    );
  });

  test('is made for an ISBN-10 too, and never for a number that isn’t an ISBN', () => {
    expect(eanBars('0-441-10402-9')).toBe(eanBars('9780441104024'));
    expect(eanBars('9780441104024')).toHaveLength(EAN_MODULES);
    expect(eanBars('9780441104025')).toBeNull();
    expect(eanBars('')).toBeNull();
  });

  test('neighbouring bars are one stripe', () => {
    expect(eanStripes('1011100')).toEqual([
      { at: 0, wide: 1 },
      { at: 2, wide: 3 },
    ]);
  });
});

describe('the words', () => {
  const text = 'Mr. Darcy is proud. Elizabeth is not. Both learn.';
  const within = (n: number) => (part: string) => part.length <= n;

  test('sentences are told apart, in Hindi too', () => {
    expect(sentencesOf(text)).toEqual([
      'Mr. Darcy is proud.',
      'Elizabeth is not.',
      'Both learn.',
    ]);
    expect(sentencesOf('होरी किसान है। उसकी एक इच्छा है।')).toHaveLength(2);
    expect(sentencesOf('J. R. R. Tolkien wrote it.')).toHaveLength(1);
  });

  test('a description is cut at the end of a sentence', () => {
    expect(cutToFit(text, within(100))).toBe(text);
    expect(cutToFit(text, within(40))).toBe(
      'Mr. Darcy is proud. Elizabeth is not.',
    );
    expect(cutToFit(text, within(12))).toBe('Mr. Darcy…');
    expect(cutToFit(text, within(1))).toBe('');
    expect(cutToFit('', within(1))).toBe('');
  });

  test('only what is known is printed', () => {
    expect(backWords({ isbn: null }, undefined)).toEqual({
      genre: '',
      about: '',
      publisher: '',
      isbn: '',
    });
    expect(
      backWords(
        { isbn: '0441104029' },
        {
          publisher: 'Chilton',
          published: '1976',
          subjects: ['Fiction', 'Science fiction'],
          description: 'Two twins.\n\nOne empire.',
          edition: {
            publisher: 'Ace',
            year: null,
            language: null,
            format: null,
            size: null,
            translator: null,
            originalTitle: null,
          },
          fetchedAt: 1,
        },
      ),
    ).toEqual({
      genre: 'Sci-fi',
      about: 'Two twins. One empire.',
      publisher: 'Ace',
      isbn: '9780441104024',
    });
  });
});
