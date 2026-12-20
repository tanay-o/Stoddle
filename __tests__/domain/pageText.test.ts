// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  aimedAt,
  canScanPages,
  inReadingOrder,
  joinLines,
  pageNumberOf,
  pagesOf,
  parseDigits,
  printedWords,
  quoteOf,
  readable,
  runAt,
  withWord,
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

describe('lines in reading order', () => {
  const at = (
    text: string,
    x: number,
    y: number,
    width: number,
    confidence = 0.9,
  ): PageLine => ({
    text,
    x,
    y,
    width,
    height: 0.02,
    confidence,
  });
  test('from the top down, whatever order they were read in', () => {
    const lines = [
      at('third', 0.1, 0.3, 0.8),
      at('first', 0.1, 0.1, 0.8),
      at('second', 0.1, 0.2, 0.8),
    ];
    expect(inReadingOrder(lines).map(l => l.text)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });
  test('one printed line read in two parts is one line, also when the page leans', () => {
    const whole = inReadingOrder([
      at('a good fortune', 0.5, 0.206, 0.4, 0.6),
      at('man in possession of', 0.1, 0.2, 0.38),
    ]);
    expect(whole).toHaveLength(1);
    expect(whole[0]).toMatchObject({
      text: 'man in possession of a good fortune',
      x: 0.1,
      y: 0.2,
      confidence: 0.6,
    });
    expect(whole[0]?.width).toBeCloseTo(0.8);
    expect(whole[0]?.height).toBeCloseTo(0.026);
  });
  test('a page number far from the running head stays its own line', () => {
    const lines = [
      at('47', 0.85, 0.05, 0.04),
      at('Pride and Prejudice', 0.1, 0.05, 0.3),
    ];
    expect(inReadingOrder(lines).map(l => l.text)).toEqual([
      'Pride and Prejudice',
      '47',
    ]);
  });
  test('lines close under each other are not joined, and empty ones go', () => {
    const lines = [
      at('one', 0.1, 0.1, 0.4),
      at('two', 0.1, 0.118, 0.4),
      at(' ', 0.1, 0.5, 0.4),
    ];
    expect(inReadingOrder(lines).map(l => l.text)).toEqual(['one', 'two']);
  });
});

/** A page of made-up lines, placed as the real photos had them (docs/DEVIATIONS.md). */
function page(
  from: number,
  to: number,
  name: string,
  { lines = 20, top = 0.1, step = 0.02, lean = 0 } = {},
): PageLine[] {
  const width = to - from;
  return Array.from({ length: lines }, (_, i) => ({
    text: `${name} line ${i} of the page`,
    x: from,
    y: top + i * step,
    width,
    height: 0.016 + Math.abs(lean) * width,
    confidence: 0.95,
    lean,
  }));
}
const texts = (lines: PageLine[]) => lines.map(l => l.text);

describe('two pages in view', () => {
  test('their lines are never mixed, however narrow the fold', () => {
    const left = page(0.17, 0.488, 'left', { lean: -0.04 });
    const right = page(0.5, 0.82, 'right', { lean: 0.04, top: 0.105 });
    const pages = pagesOf([...right, ...left].sort((a, b) => a.y - b.y));
    expect(pages.map(p => texts(inReadingOrder(p)))).toEqual([
      texts(left),
      texts(right),
    ]);
  });

  test('each has its own number', () => {
    const at = (text: string, x: number): PageLine => ({
      ...line(text, 0.83, x),
      width: 0.023,
    });
    const pages = pagesOf([
      ...page(0.17, 0.488, 'left'),
      ...page(0.5, 0.82, 'right'),
      at('112', 0.33),
      at('113', 0.64),
    ]);
    expect(pages.map(p => pageNumberOf(p, 0))).toEqual([112, 113]);
  });

  test('a sliver of the next page is left out', () => {
    const main = page(0.27, 0.74, 'main');
    expect(pagesOf([...main, ...page(0.76, 1, 'next')])).toEqual([main]);
    expect(pagesOf([...page(0, 0.2, 'before'), ...main])).toEqual([main]);
  });

  test('a page with only a title never takes the number beside it', () => {
    const number = { ...line('214', 0.84, 0.115), width: 0.047 };
    const title = [line('Book Two', 0.29, 0.43), line("Muad'Dib", 0.32, 0.44)];
    const pages = pagesOf([...page(0, 0.27, 'before'), number, ...title]);
    expect(pages).toEqual([title]);
    expect(pageNumberOf(pages[0]!, 0)).toBeNull();
  });

  test('a line read across the fold is parted at the gap between its words', () => {
    const left = page(0, 0.28, 'left', { lines: 12 });
    const right = page(0.3, 0.79, 'right', { lines: 12 });
    const as = (i: number): PageLine => ({
      ...left[i]!,
      text: `${left[i]!.text} ${right[i]!.text}`,
      width: 0.79,
      breaks: [
        { at: 5, x: 0.06 },
        { at: left[i]!.text.length + 1, x: 0.29 },
        { at: left[i]!.text.length + 7, x: 0.4 },
      ],
    });
    const mixed = left.flatMap((l, i) => (i % 2 ? [as(i)] : [l, right[i]!]));
    const pages = pagesOf(mixed);
    expect(pages).toHaveLength(1);
    expect(texts(inReadingOrder(pages[0]!))).toEqual(texts(right));
  });

  test('one page stays one, with notes in its margin or short lines', () => {
    const main = page(0.2, 0.8, 'main');
    const note = { ...line('lovely', 0.4, 0.85), width: 0.1 };
    expect(pagesOf([...main, note])).toEqual([[...main, note]]);
    const poem = main.map((l, i) => ({ ...l, width: 0.2 + (i % 3) * 0.1 }));
    expect(pagesOf(poem)).toEqual([poem]);
    expect(pagesOf([])).toEqual([[]]);
  });

  test('the one at the middle of the photo is the one meant', () => {
    expect(aimedAt([page(0.05, 0.4, 'a'), page(0.45, 0.8, 'b')])).toBe(1);
    expect(aimedAt([page(0.2, 0.7, 'a'), page(0.72, 1, 'b')])).toBe(0);
    expect(aimedAt([[]])).toBe(0);
  });
});

describe('a page that leans', () => {
  test('keeps its lines apart, though their boxes overlap', () => {
    for (const lean of [-0.15, 0.15]) {
      const lines = page(0.2, 0.75, 'leaning', { lean, step: 0.016 });
      expect(texts(inReadingOrder([...lines].reverse()))).toEqual(texts(lines));
    }
  });

  test('a line read in two parts is joined along the lean', () => {
    const [l] = page(0.2, 0.8, 'x', { lines: 1, lean: 0.1 });
    const part = (text: string, x: number, width: number): PageLine => ({
      ...l!,
      text,
      x,
      width,
      height: 0.016 + 0.1 * width,
      y: 0.1 + 0.1 * (x - 0.2),
    });
    expect(
      texts(inReadingOrder([part('halves', 0.51, 0.3), part('two', 0.2, 0.3)])),
    ).toEqual(['two halves']);
  });
});

describe('what stands beside a page number', () => {
  test('an ornament read as a digit is not the number', () => {
    const foot = (text: string) =>
      pageNumberOf([...body, line(text, 0.95)], 300);
    expect(foot('साता वारांची कहाणी ७ ५७')).toBe(57);
    expect(foot('५६ ७ हसवणूक')).toBe(56);
    expect(foot('OLD TALES 7 93')).toBe(93);
  });

  test('a note in pen running into a number at the middle', () => {
    const main = page(0.25, 0.75, 'main');
    const note = {
      ...line('to bring up / start a new 106', 0.7, 0.2),
      width: 0.31,
    };
    const under = { ...line('subject', 0.74, 0.33), width: 0.09 };
    expect(pageNumberOf([...main, note, under], 0)).toBe(106);
    // Not at the middle: the end of a sentence.
    expect(pageNumberOf([...main, { ...note, x: 0.3 }], 0)).toBeNull();
  });
});

describe('words and lines to tap', () => {
  const lines = [
    'He was first to enter a neigh-',
    'bourhood so small.',
    'It rained.',
  ];

  test('a word split over two lines is one word', () => {
    const words = printedWords(lines);
    expect(words.map(w => w.text)).toEqual(
      'He was first to enter a neighbourhood so small. It rained.'.split(' '),
    );
    expect(words[6]).toMatchObject({ line: 0, at: 6, lines: 2 });
  });

  test('a corrected word changes only itself', () => {
    const words = printedWords(lines);
    expect(withWord(lines, words[9], ' It ')).toEqual(lines);
    expect(withWord(lines, words[8], 'tall.')[1]).toBe('bourhood so tall.');
    expect(withWord(lines, words[6], 'village')).toEqual([
      'He was first to enter a village',
      'so small.',
      'It rained.',
    ]);
    expect(withWord(lines, words[6], '  ')).toEqual(lines);
  });

  test('a quote from lines apart has a mark between them', () => {
    expect(quoteOf(lines, new Set([1, 0]))).toBe(
      'He was first to enter a neighbourhood so small.',
    );
    const apart = quoteOf(['One line.', 'Two.', 'Three.'], new Set([2, 0]));
    expect(apart).toMatch(/^One line\..*(…|\.\.\.).*Three\.$/s);
  });

  test('Edit is for the chosen lines next to each other', () => {
    const chosen = new Set([1, 2, 3, 6]);
    expect(runAt(chosen, 2)).toEqual([1, 3]);
    expect(runAt(chosen, 6)).toEqual([6, 6]);
    expect(runAt(chosen, 4)).toBeNull();
  });
});
