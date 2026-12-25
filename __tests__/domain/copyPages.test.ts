// SPDX-License-Identifier: AGPL-3.0-or-later
import { copyPages, lentPages } from '../../src/domain/copyPages';
import type { LoanExtras } from '../../src/domain/loans';

const none = { cameFrom: null, condition: null };
const from = (name: string, extras: LoanExtras) => ({ name, extras });

test('where it came from is first, and an empty page is last', () => {
  const pages = copyPages(
    { cameFrom: 'The station market', condition: 'read' },
    [],
  );
  expect(pages.map(p => p.kind)).toEqual(['from', 'empty']);
  expect(pages[0]).toMatchObject({
    who: 'Where it came from',
    sub: 'Only you see this page',
    text: 'The station market',
    condition: 'Well read',
    spoken: 'The station market. Condition: Well read',
  });
  expect(pages[1]).toMatchObject({
    who: 'An empty page',
    sub: 'For the next reader',
  });
});

test('a copy with nothing noted says how to add it', () => {
  expect(copyPages(null, [])[0]).toMatchObject({
    text: '',
    condition: null,
    spoken: 'Nothing noted yet',
  });
});

test('what readers left is in page order, and what has no page comes after', () => {
  const pages = copyPages(none, [
    from('Jonah', {
      rating: 4,
      review: 'Loved it',
      quotes: [
        { text: 'Late', page: 300 },
        { text: 'Early', page: 8 },
      ],
      notes: ['The map helps'],
    }),
    from('Priya', {
      words: [
        { word: 'melange', meaning: 'the spice', page: 52 },
        { word: 'sietch', meaning: null, page: null },
      ],
    }),
  ]);
  expect(pages.slice(1, -1).map(p => [p.who, p.sub, p.word ?? p.text])).toEqual(
    [
      ['Left by Jonah', 'Page 8', 'Early'],
      ['Left by Priya', 'Page 52', 'melange'],
      ['Left by Jonah', 'Page 300', 'Late'],
      ['Left by Jonah', 'About the book', 'Loved it'],
      ['Left by Jonah', 'A note, no page', 'The map helps'],
      ['Left by Priya', 'A word, no page', 'sietch'],
    ],
  );
  expect(pages[1].heading).toBe('Jonah kept this');
  expect(pages[1].spoken).toBe('A quote: Early');
  expect(pages[2].spoken).toBe('A word: melange. the spice');
  expect(pages[4].spoken).toBe('4 of 5. Loved it');
  expect(new Set(pages.map(p => p.key)).size).toBe(pages.length);
});

test('a reader with no name is a friend, and a rating alone still has its page', () => {
  expect(copyPages(none, [from('', { rating: 5 })])[1]).toMatchObject({
    who: 'Left by a friend',
    heading: "A friend's rating",
    text: '5 of 5',
  });
});

test('a long text goes on over the next pages, and none of it is lost', () => {
  const text = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ');
  const parts = copyPages(none, [
    from('Jonah', { quotes: [{ text, page: 9 }] }),
  ]).slice(1, -1);
  expect(parts.length).toBeGreaterThan(2);
  expect(parts.map(p => p.text).join(' ')).toBe(text);
  expect(parts[1].sub).toBe(`Page 9, part 2 of ${parts.length}`);
  // Wide letters fill a page sooner, and a word with no end is cut.
  const wide = copyPages(none, [
    from('Jonah', { notes: ['字'.repeat(300)] }),
  ]).slice(1, -1);
  expect(wide.map(p => p.text).join('')).toBe('字'.repeat(300));
  expect(Math.max(...wide.map(p => p.text.length))).toBeLessThan(130);
});

test('your own pages are among the others by page, and change none of their paper', () => {
  const jonah = from('Jonah', {
    quotes: [
      { text: 'Early', page: 2 },
      { text: 'Late', page: 90 },
    ],
  });
  const mine = {
    id: 'm',
    bookId: 'b1',
    page: 40,
    kind: 'printed' as const,
    text: 'I must not fear.',
    marks: [],
    stuck: [
      {
        id: 't',
        item: { kind: 'tab' as const, colour: 'normal-Blue' as const },
        side: 'top' as const,
        at: 0,
      },
    ],
    drawing: [],
    photo: null,
    createdAt: 1,
    updatedAt: 1,
  };
  const before = copyPages(none, [jonah]);
  const after = copyPages(none, [jonah], [mine]);
  expect(after.map(p => p.sub)).toContain('Page 40');
  expect(after[2]).toMatchObject({
    key: 'own m',
    who: 'A page you scanned',
    sub: 'Page 40',
    own: mine,
    spoken: 'I must not fear.. One thing stuck on',
  });
  expect(after.filter(p => !p.own).map(p => p.key)).toEqual(
    before.map(p => p.key),
  );
});

describe('a lent book', () => {
  const lentPage = (id: string, page: number, earlier: any = null) => ({
    id,
    page,
    kind: 'written' as const,
    text: 'Hello',
    marks: [],
    stuck: [],
    drawing: [],
    photo: null,
    earlier,
  });

  test('shows whose each page is, locks theirs, and never where it came from', () => {
    const pages = lentPages(
      'Tanvi',
      {
        quotes: [{ text: 'Q', page: 20 }],
        words: [],
        earlier: [{ name: null, extras: { notes: ['N'] } }],
        pages: [
          lentPage('a', 10),
          lentPage('b', 30, { name: null }),
          lentPage('c', 40, { name: 'Jonah' }),
        ],
      },
      [],
    );
    expect(pages.map(p => [p.who, p.sub, p.locked ?? false])).toEqual([
      ["Tanvi's page", 'Page 10', true],
      ['From Tanvi', 'Page 20', false],
      ['From an earlier reader', 'Page 30', true],
      ['From Jonah', 'Page 40', true],
      ['From an earlier reader', 'A note, no page', false],
      ['An empty page', 'For the next reader', false],
    ]);
    // Nothing of theirs can be taken out by the borrower.
    expect(pages.some(p => p.left || p.pick)).toBe(false);
  });
});

test('what a friend left can be taken out one by one; the rest stays', () => {
  const extras = {
    quotes: [
      { text: 'One', page: 1 },
      { text: 'Two', page: 2 },
    ],
    out: ['quote 0'],
  };
  const pages = copyPages(null, [{ name: 'Ana', loanId: 'L1', extras }]);
  expect(pages.filter(p => p.kind === 'quote')).toMatchObject([
    { text: 'Two', left: { loanId: 'L1', key: 'quote 1' } },
  ]);
});
