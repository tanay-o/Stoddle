// SPDX-License-Identifier: AGPL-3.0-or-later
import { cleanLetters } from '../../src/domain/letters';

test('up to three, as they were typed', () => {
  expect(cleanLetters('MO')).toBe('MO');
  expect(cleanLetters('m.o')).toBe('m.o');
  expect(cleanLetters('Morgan')).toBe('Mor');
  expect(cleanLetters(' M  O ')).toBe('MO');
  expect(cleanLetters('R2')).toBe('R2');
  expect(cleanLetters(7)).toBe('');
});

test('a mark goes with its letter and isn’t counted', () => {
  expect(cleanLetters('é\u0301ab')).toBe('é\u0301ab');
  expect(cleanLetters('नीलम')).toBe('नीलम');
  expect(cleanLetters('किताब')).toBe('किताब');
  expect(cleanLetters('কবিতা')).toBe('কবিতা');
  expect(cleanLetters('שלום')).toBe('שלו');
  expect(cleanLetters('東京都庁')).toBe('東京都');
  expect(cleanLetters('𠮷野家')).toBe('𠮷野家');
});

test('nothing unseen, no emoji, no pile of marks', () => {
  expect(cleanLetters('A\u202eB\u200b\n')).toBe('AB');
  expect(cleanLetters('🦊M🇮🇳O👍🏽')).toBe('MO');
  expect(cleanLetters('\u0301')).toBe('');
  expect(cleanLetters('a' + '\u0301'.repeat(50))).toBe('a\u0301\u0301\u0301');
  expect(cleanLetters('\u200b'.repeat(100_000) + 'A')).toBe('');
});
