// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  canScanPages,
  joinLines,
  pageNumberOf,
  parseDigits,
  readable,
  wordsOf,
} from '../../src/domain/pageText';
import type { PageLine } from '../../src/domain/pageText';

/** A line at `y` from the top (0) to the bottom (1). */
const line = (
  text: string,
  y: number,
  x = 0.4,
  confidence = 0.95,
): PageLine => ({
  text,
  x,
  y,
  width: 0.2,
  height: 0.02,
  confidence,
});
const body = [
  line('It is a truth universally acknowledged, that a single', 0.2, 0.1),
  line('man in possession of a good fortune, must be in', 0.24, 0.1),
  line('want of a wife.', 0.28, 0.1),
];

describe('digits', () => {
  test('Latin and Devanagari', () => {
    expect(parseDigits('142')).toBe(142);
    expect(parseDigits('१४२')).toBe(142);
    expect(parseDigits('14२')).toBeNull();
    expect(parseDigits('xiv')).toBeNull();
    expect(parseDigits('0')).toBeNull();
  });
});

describe('the page number', () => {
  test('at the foot or the head of the page', () => {
    expect(pageNumberOf([...body, line('142', 0.95)], 300)).toBe(142);
    expect(pageNumberOf([line('143', 0.04, 0.85), ...body], 300)).toBe(143);
    expect(pageNumberOf([...body, line('१४२', 0.95)], 300)).toBe(142);
  });

  test('with dashes, brackets or the word page round it', () => {
    expect(pageNumberOf([...body, line('— 142 —', 0.95)], 300)).toBe(142);
    expect(pageNumberOf([...body, line('[142]', 0.95)], 300)).toBe(142);
    expect(pageNumberOf([...body, line('Page 142', 0.95)], 300)).toBe(142);
    expect(pageNumberOf([...body, line('142 | Dune', 0.95)], 300)).toBe(142);
  });

  test('in a running head, before or after the title', () => {
    expect(
      pageNumberOf([line('142 PRIDE AND PREJUDICE', 0.04), ...body], 300),
    ).toBe(142);
    expect(
      pageNumberOf([line('PRIDE AND PREJUDICE 143', 0.04), ...body], 300),
    ).toBe(143);
  });

  test('none when there is none, or only a number in the text', () => {
    expect(pageNumberOf(body, 300)).toBeNull();
    expect(
      pageNumberOf([line('He had 142 sheep and a dog', 0.5), ...body], 300),
    ).toBeNull();
    expect(pageNumberOf([line('142', 0.5), ...body], 300)).toBeNull();
    expect(pageNumberOf([], 300)).toBeNull();
  });

  test('not a year, a chapter, a roman numeral or a page past the end', () => {
    expect(pageNumberOf([...body, line('xiv', 0.95)], 300)).toBeNull();
    expect(pageNumberOf([line('Chapter 12', 0.05), ...body], 300)).toBeNull();
    expect(pageNumberOf([line('अध्याय १२', 0.05), ...body], 300)).toBeNull();
    expect(pageNumberOf([line('LONDON 1984', 0.05), ...body], 0)).toBeNull();
    expect(pageNumberOf([...body, line('950', 0.95)], 300)).toBeNull();
    // With no page count there is nothing to check it against.
    expect(pageNumberOf([...body, line('950', 0.95)], 0)).toBe(950);
  });

  test('a number alone beats one in a running head', () => {
    expect(
      pageNumberOf([line('CATCH 22', 0.04), ...body, line('142', 0.95)], 300),
    ).toBe(142);
  });

  test('one read badly is not suggested', () => {
    expect(
      pageNumberOf([...body, line('142', 0.95, 0.4, 0.2)], 300),
    ).toBeNull();
  });
});

describe('joining lines', () => {
  test('lines become one text, and a word split by a hyphen is mended', () => {
    expect(joinLines(['It was a bright cold', 'day in April.'])).toBe(
      'It was a bright cold day in April.',
    );
    expect(joinLines(['the clocks were strik-', 'ing thirteen.'])).toBe(
      'the clocks were striking thirteen.',
    );
    expect(joinLines(['strik\u00ad', 'ing'])).toBe('striking');
  });

  test('a hyphen stays before a capital or a number, and a dash stays a dash', () => {
    expect(joinLines(['the Anglo-', 'Saxon kings'])).toBe(
      'the Anglo-Saxon kings',
    );
    expect(joinLines(['he said —', 'and left'])).toBe('he said — and left');
  });

  test('lines not next to each other are marked as cut', () => {
    expect(joinLines(['One.', null, 'Three.'])).toBe('One. […] Three.');
  });

  test('a mended hyphen works for Hindi too, and blank lines are dropped', () => {
    expect(joinLines(['वह घर', ' ', 'गया।'])).toBe('वह घर गया।');
  });
});

test('a line splits into words to tap, without the marks round them', () => {
  expect(wordsOf('“Kanly,” she said—the well-known art.')).toEqual([
    'Kanly',
    'she',
    'said',
    'the',
    'well-known',
    'art',
  ]);
  expect(wordsOf('वह घर गया।')).toEqual(['वह', 'घर', 'गया']);
  expect(wordsOf("don't 142 …")).toEqual(["don't"]);
});

test('little or nothing read is not a page', () => {
  expect(readable([])).toBe(false);
  expect(readable([line('a', 0.5)])).toBe(false);
  expect(readable([line('142', 0.95)])).toBe(true);
  expect(readable(body)).toBe(true);
  expect(readable(body.map(l => ({ ...l, confidence: 0.1 })))).toBe(false);
});

describe('who can scan pages', () => {
  const loan = (role: 'lender' | 'borrower', state: string) =>
    ({ role, state } as Parameters<typeof canScanPages>[1]);
  test('a book you own, or are borrowing now', () => {
    expect(canScanPages({ owned: true }, null)).toBe(true);
    expect(canScanPages({ owned: false }, null)).toBe(false);
    expect(canScanPages({ owned: false }, loan('borrower', 'active'))).toBe(
      true,
    );
  });
  test('not before the loan starts, after it ends, or as its lender', () => {
    for (const state of ['offered', 'returned', 'declined', 'withdrawn'])
      expect(canScanPages({ owned: false }, loan('borrower', state))).toBe(
        false,
      );
    expect(canScanPages({ owned: false }, loan('lender', 'active'))).toBe(
      false,
    );
  });
});
