// SPDX-License-Identifier: AGPL-3.0-or-later
import { paragraphsOf } from '../../src/domain/paragraphs';
import { SAMPLE_PAGE } from '../../src/domain/samplePage';
import type { PageLine } from '../../src/domain/pageText';

interface Row {
  text: string;
  /** How far in it starts and how far short it ends, as parts of the text's width. */
  in?: number;
  short?: number;
  /** Lines of room over it, besides its own. */
  over?: number;
  tall?: number;
}
const row = (text: string, more: Omit<Row, 'text'> = {}): Row => ({
  text,
  ...more,
});
const indented = (text: string, more: Omit<Row, 'text'> = {}) =>
  row(text, { in: 0.045, ...more });

/** Made-up lines, laid out as the real photos had them: `drift` moves the margin down the page. */
function set(
  rows: Row[],
  {
    left = 0.2,
    width = 0.6,
    top = 0.12,
    step = 0.02,
    drift = (_y: number): number => 0,
  } = {},
): PageLine[] {
  let y = top;
  return rows.map(r => {
    y += step * (1 + (r.over ?? 0));
    const x = left + drift(y) + (r.in ?? 0) * width;
    const end = left + drift(y) + width * (1 - (r.short ?? 0));
    return {
      text: r.text,
      x,
      y,
      width: end - x,
      height: 0.014 * (r.tall ?? 1),
      confidence: 0.95,
      lean: 0,
    };
  });
}

const FERRY = [
  indented('The rain had stopped before the ferry left, and'),
  row('nobody on the quay looked up to see it go. The'),
  row('ropes came in wet.', { short: 0.6 }),
  indented('“Is that everyone?” the captain asked.', { short: 0.2 }),
  indented('“Everyone who is coming.”', { short: 0.5 }),
  indented('She counted them again all the same, slowly, as'),
  row('if a passenger might be hiding behind another, and'),
  row('wrote the number down in the book.', { short: 0.35 }),
  indented('Nobody spoke until the lights were gone and the'),
  row('water was as dark as the sky over it.', { short: 0.25 }),
];
const FERRY_TEXT = [
  'The rain had stopped before the ferry left, and nobody on the quay looked up to see it go. The ropes came in wet.',
  '“Is that everyone?” the captain asked.',
  '“Everyone who is coming.”',
  'She counted them again all the same, slowly, as if a passenger might be hiding behind another, and wrote the number down in the book.',
  'Nobody spoke until the lights were gone and the water was as dark as the sky over it.',
].join('\n');

describe('a page as paragraphs', () => {
  test('an indent starts one, also for lines of talk one after another', () => {
    expect(paragraphsOf(set(FERRY))).toBe(FERRY_TEXT);
  });

  test('the margin may lean or curve by more than an indent', () => {
    expect(paragraphsOf(set(FERRY, { drift: y => (y - 0.12) * 0.4 }))).toBe(
      FERRY_TEXT,
    );
    expect(
      paragraphsOf(set(FERRY, { drift: y => 2 * (y - 0.22) ** 2 - y * 0.1 })),
    ).toBe(FERRY_TEXT);
  });

  test('small slips in where lines were found change nothing', () => {
    const slips = [3, -4, 2, 0, -3, 4, -2, 3, -4, 1];
    expect(
      paragraphsOf(
        set(FERRY).map((l, i) => ({ ...l, x: l.x + slips[i]! / 1000 })),
      ),
    ).toBe(FERRY_TEXT);
  });

  test('with no indents, a short last line or a gap ends one', () => {
    expect(
      paragraphsOf(
        set([
          row('The rain had stopped before the ferry left, and'),
          row('nobody looked up.', { short: 0.6 }),
          row('The captain counted them again all the same, and'),
          row('wrote the number down in the book by the wheel.'),
          row('Later the lights were gone and the water was as', {
            over: 1,
          }),
          row('dark as the sky over it.', { short: 0.5 }),
        ]),
      ),
    ).toBe(
      [
        'The rain had stopped before the ferry left, and nobody looked up.',
        'The captain counted them again all the same, and wrote the number down in the book by the wheel.',
        'Later the lights were gone and the water was as dark as the sky over it.',
      ].join('\n'),
    );
  });

  test('a page of one long paragraph stays one', () => {
    const lines = Array.from({ length: 12 }, (_, i) =>
      row(`these are the words of the line at ${'abcdefghijkl'[i]}`),
    );
    expect(paragraphsOf(set(lines))).toBe(lines.map(l => l.text).join(' '));
  });

  test('a word split at a line’s end is mended', () => {
    expect(
      paragraphsOf(
        set([
          indented('He raised a hand, and the talk of the store-'),
          row('houses stopped at once.', { short: 0.5 }),
        ]),
      ),
    ).toBe(
      'He raised a hand, and the talk of the storehouses stopped at once.',
    );
  });

  test('a longer passage set in from the margin is not cut into lines', () => {
    const text = paragraphsOf(
      set([
        ...FERRY,
        indented('Dear all, the crossing was calm and we are well and', {
          over: 1,
        }),
        indented('dry, and the captain says that we will be home before'),
        indented('the week is out.', { short: 0.6 }),
      ]),
    );
    expect(text.split('\n').pop()).toBe(
      'Dear all, the crossing was calm and we are well and dry, and the captain says that we will be home before the week is out.',
    );
  });

  test('verse keeps its lines', () => {
    const verse = [
      row('The ferry goes', { short: 0.6 }),
      row('and comes again by night', { short: 0.45 }),
      row('with nobody aboard', { short: 0.55 }),
      row('to see the light', { short: 0.62 }),
      row('that burns above the harbour wall until the day', { short: 0 }),
      row('is bright', { short: 0.8 }),
    ];
    expect(paragraphsOf(set(verse)).split('\n').slice(0, 5)).toEqual(
      verse
        .slice(0, 4)
        .map(l => l.text)
        .concat('that burns above the harbour wall until the day is bright'),
    );
  });

  test('Hindi and Marathi', () => {
    expect(
      paragraphsOf(
        set([
          indented('नाव सुटली तेव्हा पाऊस थांबला होता आणि'),
          row('धक्क्यावर कोणीही वर पाहिले नाही.', { short: 0.3 }),
          indented('कप्तानाने पुन्हा एकदा सगळ्यांना मोजले आणि'),
          row('आकडा वहीत लिहून ठेवला।', { short: 0.4 }),
          indented('मग सगळे शांत झाले आणि दिवे दिसेनासे'),
          row('झाले.', { short: 0.8 }),
        ]),
      ),
    ).toBe(
      [
        'नाव सुटली तेव्हा पाऊस थांबला होता आणि धक्क्यावर कोणीही वर पाहिले नाही.',
        'कप्तानाने पुन्हा एकदा सगळ्यांना मोजले आणि आकडा वहीत लिहून ठेवला।',
        'मग सगळे शांत झाले आणि दिवे दिसेनासे झाले.',
      ].join('\n'),
    );
  });

  test('the simulators’ sample page', () => {
    const text = paragraphsOf(SAMPLE_PAGE).split('\n');
    expect(text.map(p => p.split(' ')[0])).toEqual([
      'However',
      '“My',
      'Mr.',
      '“But',
    ]);
    expect(text[0]).toMatch(/entering a neighbourhood.*their daughters\.$/);
  });

  test('nothing read is nothing', () => {
    expect(paragraphsOf([])).toBe('');
  });
});

describe('what is taken out of a page', () => {
  const foot = (text: string, more = {}): PageLine => ({
    text,
    x: 0.48,
    y: 0.93,
    width: 0.04,
    height: 0.014,
    confidence: 0.95,
    lean: 0,
    ...more,
  });
  const head = (text: string, x: number, width: number): PageLine =>
    foot(text, { x, width, y: 0.09 });

  test('its number, at the foot', () => {
    expect(paragraphsOf([...set(FERRY), foot('57')])).toBe(FERRY_TEXT);
    expect(paragraphsOf([...set(FERRY), foot('— ५७ —')])).toBe(FERRY_TEXT);
  });

  test('the title at the top, with the number beside it at either end', () => {
    for (const lines of [
      [head('58 The Night Ferry', 0.2, 0.3)],
      [head('The Night Ferry 57', 0.5, 0.3)],
      [head('58', 0.2, 0.03), head('The Night Ferry', 0.4, 0.2)],
      [head('The Night Ferry', 0.4, 0.2), head('57', 0.77, 0.03)],
    ])
      expect(paragraphsOf([...lines, ...set(FERRY)])).toBe(FERRY_TEXT);
  });

  test('the title at the top with the number at the foot', () => {
    expect(
      paragraphsOf([
        head('The Night Ferry', 0.4, 0.2),
        ...set(FERRY),
        foot('57'),
      ]),
    ).toBe(FERRY_TEXT);
  });

  test('a chapter’s title stays: larger, far above the text, or numbered', () => {
    const large = row('The Crossing', { in: 0.35, short: 0.35, tall: 1.6 });
    const [first, ...rest] = FERRY;
    for (const [title, over] of [
      [large, 1],
      [{ ...large, tall: 1 }, 4],
      [{ ...large, tall: 1, text: 'Chapter 5' }, 1],
    ] as const)
      expect(
        paragraphsOf([
          ...set([title, { ...first!, over }, ...rest]),
          foot('57'),
        ]),
      ).toBe(`${title.text}\n${FERRY_TEXT}`);
  });

  test('the first line of the text is not a title, however short', () => {
    const rows = [row('ropes came in wet.', { short: 0.6 }), ...FERRY];
    expect(paragraphsOf([...set(rows), foot('57')])).toBe(
      `ropes came in wet.\n${FERRY_TEXT}`,
    );
  });

  test('a note in pen stays, without the page number it runs into', () => {
    const text = paragraphsOf([
      ...set(FERRY),
      foot('to set off 57', { x: 0.3, width: 0.24 }),
    ]);
    expect(text).toBe(`${FERRY_TEXT}\nto set off`);
  });

  test('the title beside the number at the foot', () => {
    for (const said of [
      'रात्रीची नाव ७ ५७',
      'रात्रीची नाव  ५७',
      'NIGHT FERRY 57',
    ])
      expect(
        paragraphsOf([...set(FERRY), foot(said, { x: 0.5, width: 0.3 })]),
      ).toBe(FERRY_TEXT);
  });

  test('a number that ends the text stays', () => {
    const rows = [
      ...FERRY,
      indented('There were many more than she had thought, and'),
      row('she wrote down 57', { short: 0.6 }),
    ];
    expect(paragraphsOf(set(rows, { top: 0.6 }))).toMatch(/wrote down 57$/);
  });
});
