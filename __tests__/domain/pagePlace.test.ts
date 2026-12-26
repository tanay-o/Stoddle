// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BACK_PAGE,
  FRONT_PAGE,
  firstPlace,
  hasPlace,
  numberOn,
  pageNumbers,
  placeName,
  placeOf,
  printedOn,
} from '../../src/domain/pagePlace';
import { inBookOrder } from '../../src/domain/bookPages';
import type { OwnPage } from '../../src/domain/bookPages';
import { bookTabs } from '../../src/domain/bookTabs';
import { copyPages } from '../../src/domain/copyPages';
import { readLentPage } from '../../src/domain/loanFiles';

const page = (
  id: string,
  at: number,
  more: Partial<OwnPage> = {},
): OwnPage => ({
  id,
  bookId: 'b1',
  page: at,
  kind: 'written',
  text: id,
  marks: [],
  stuck: [],
  drawing: [],
  photo: null,
  createdAt: 1,
  updatedAt: 1,
  ...more,
});
const all = [
  page('last', BACK_PAGE),
  page('mid', 58),
  page('first', FRONT_PAGE),
];

test('a page is at the front, on a page or at the back, and says so', () => {
  expect([FRONT_PAGE, 1, 58, BACK_PAGE].map(placeOf)).toEqual([
    'front',
    'page',
    'page',
    'back',
  ]);
  expect([FRONT_PAGE, 58, BACK_PAGE].map(placeName)).toEqual([
    'At the front',
    'Page 58',
    'At the back',
  ]);
});

test('only a page with a number has one printed, and a draft has none yet', () => {
  expect([FRONT_PAGE, 58, BACK_PAGE].map(numberOn)).toEqual([null, 58, null]);
  expect(printedOn({ page: 58 })).toBe(58);
  expect(printedOn({ page: 58, draft: true })).toBeNull();
});

test('the front comes before every page and the back after them, in the book too', () => {
  expect(inBookOrder(all).map(p => p.id)).toEqual(['first', 'mid', 'last']);
  const shown = copyPages(null, [], all).filter(p => p.own);
  expect(shown.map(p => p.sub)).toEqual([
    'At the front',
    'Page 58',
    'At the back',
  ]);
});

test('a tab on them sticks out near the covers, whether the length is known or not', () => {
  const stuck: OwnPage['stuck'] = [
    {
      id: 't',
      item: { kind: 'tab', colour: 'normal-Blue' },
      side: 'right',
      at: 0.5,
    },
  ];
  for (const total of [300, 0]) {
    const depth = (id: string) =>
      bookTabs(
        all.map(p => ({ ...p, stuck })),
        total,
      ).find(t => t.pageId === id)!.depth;
    expect(depth('first')).toBeGreaterThan(0);
    expect(depth('first')).toBeLessThan(depth('mid'));
    expect(depth('mid')).toBeLessThan(depth('last'));
    expect(depth('last')).toBeLessThan(1);
  }
});

test('a page sent with a book keeps its place, and one with none is refused', () => {
  const sent = (at: unknown) =>
    readLentPage(
      JSON.stringify({ id: 'a', kind: 'written', text: 'x', page: at }),
    );
  expect(sent(FRONT_PAGE)?.page).toBe(FRONT_PAGE);
  expect(sent(BACK_PAGE)?.page).toBe(BACK_PAGE);
  for (const wrong of [-1, BACK_PAGE + 1, 1.5, '5', null]) {
    expect(hasPlace(wrong)).toBe(false);
    expect(sent(wrong)).toBeNull();
  }
});

test('a new page waits on the page being read, or at the front', () => {
  expect(firstPlace(58, 300)).toBe(58);
  expect(firstPlace(0, 300)).toBe(FRONT_PAGE);
  expect(firstPlace(400, 300)).toBe(300);
  expect(firstPlace(400, 0)).toBe(400);
});

test('there are as many numbers as pages, and plenty when that isn’t known', () => {
  expect(pageNumbers(3, 1)).toEqual([1, 2, 3]);
  expect(pageNumbers(0, 1)).toHaveLength(2000);
  expect(pageNumbers(0, 5000)).toContain(5000);
});
