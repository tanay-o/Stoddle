// SPDX-License-Identifier: AGPL-3.0-or-later
import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { SearchHit } from '../../src/domain/bookLookup';
import { useAppearance } from '../../src/stores/appearance';
import { hitKey } from '../../src/domain/bookSearch';
import { findHit, useBookSearch } from '../../src/stores/bookSearch';
import { useOtherLibraries } from '../../src/stores/otherLibraries';

const now = () => useBookSearch.getState();
const hit = (n: number, over: Partial<SearchHit> = {}): SearchHit => ({
  title: `Book ${n}`,
  author: 'Someone',
  totalPages: 100 + n,
  coverId: n,
  workId: `OL${n}W`,
  year: '1990',
  ...over,
});
const five = (page: number) =>
  Array.from({ length: 5 }, (_, i) => hit((page - 1) * 5 + i + 1));
/** Lets the covers, which nobody awaits, come in. */
const settle = () =>
  new Promise<void>(resolve => setImmediate(() => resolve()));

let searchPage: jest.Mock;
let cover: jest.Mock;
let coverByIsbn: jest.Mock;
let description: jest.Mock;

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  useAppearance.setState({ internet: 'always' });
  searchPage = jest.fn(async (_query: string, page: number) => ({
    hits: five(page),
    total: 12,
  }));
  cover = jest.fn(async (id: number) => `data:${id}`);
  coverByIsbn = jest.fn(async () => 'data:isbn');
  description = jest.fn(async () => 'About it.');
  setBookLookup({
    searchPage,
    cover,
    coverByIsbn,
    description,
  } as unknown as BookLookup);
  now().leave();
});
afterEach(() => jest.restoreAllMocks());

test('five books and their covers come, then the next five, to the end', async () => {
  await now().search(' dune ');
  await settle();
  expect(searchPage.mock.calls).toEqual([['dune', 1]]);
  expect(now().hits).toHaveLength(5);
  expect(cover).toHaveBeenCalledTimes(5);
  expect(now().covers.OL3W).toBe('data:3');
  expect(now().done).toBe(false);

  await now().more();
  await now().more();
  await now().more();
  expect(searchPage.mock.calls.map(call => call[1])).toEqual([1, 2, 3]);
  expect(now().done).toBe(true);
});

test('only one page loads at a time, and the end reached meanwhile brings one more', async () => {
  await now().search('dune');
  let answer: (page: unknown) => void = () => {};
  searchPage.mockImplementationOnce(
    () => new Promise(resolve => (answer = resolve)),
  );
  const second = now().more();
  await now().more();
  await now().more();
  expect(searchPage).toHaveBeenCalledTimes(2);
  answer({ hits: five(2), total: 50 });
  await second;
  expect(searchPage.mock.calls.map(call => call[1])).toEqual([1, 2, 3]);
  expect(now().loading).toBe(false);
});

test('five books that leave room on the screen are followed by the next five', async () => {
  // The list tells its end once a height, and the placeholders are as tall as the books.
  const first = now().search('dune');
  await now().more();
  await first;
  expect(searchPage.mock.calls.map(call => call[1])).toEqual([1, 2]);
});

test('an answer to an older search is dropped, with its covers', async () => {
  let answer: (page: unknown) => void = () => {};
  searchPage.mockImplementationOnce(
    () => new Promise(resolve => (answer = resolve)),
  );
  const old = now().search('dune');
  await now().search('emma');
  answer({ hits: [hit(99)], total: 1 });
  await old;
  await settle();
  expect(now().asked).toBe('emma');
  expect(now().hits.map(h => h.workId)).not.toContain('OL99W');
  expect(cover).not.toHaveBeenCalledWith(99);
});

test('a page that fails keeps the list, waits for Try again, then goes on', async () => {
  await now().search('dune');
  searchPage.mockRejectedValueOnce(new LookupError('timeout', 'slow'));
  await now().more();
  expect(now().hits).toHaveLength(5);
  expect(now().error?.kind).toBe('timeout');
  // The list reaching its end again doesn't hammer Open Library.
  await now().more();
  expect(searchPage).toHaveBeenCalledTimes(2);
  await now().retry();
  expect(searchPage).toHaveBeenLastCalledWith('dune', 2);
  expect(now().error).toBeNull();
  expect(now().hits).toHaveLength(10);
});

test('one cover that fails, or is missing, leaves the others alone', async () => {
  cover.mockImplementation(async (id: number) => {
    if (id === 2) throw new LookupError('timeout', 'slow');
    return id === 3 ? null : `data:${id}`;
  });
  await now().search('dune');
  await settle();
  expect(now().covers).toEqual({
    OL1W: 'data:1',
    OL2W: null,
    OL3W: null,
    OL4W: 'data:4',
    OL5W: 'data:5',
  });
});

test('a cover is asked for by the ISBN only when an ISBN was typed and there is no number', async () => {
  searchPage.mockResolvedValue({
    hits: [hit(1, { coverId: null, isbn: '9780441172719' })],
    total: 1,
  });
  await now().search('9780441172719');
  await settle();
  expect(coverByIsbn).toHaveBeenCalledWith('9780441172719');
  expect(now().covers.OL1W).toBe('data:isbn');

  coverByIsbn.mockClear();
  searchPage.mockResolvedValue({ hits: [hit(1, { coverId: null })], total: 1 });
  await now().search('book');
  await settle();
  expect(coverByIsbn).not.toHaveBeenCalled();
  expect(now().covers.OL1W).toBeNull();
});

test('a page of books already listed goes straight on to the next', async () => {
  await now().search('dune');
  searchPage.mockResolvedValueOnce({ hits: five(1), total: 12 });
  await now().more();
  expect(searchPage.mock.calls.map(call => call[1])).toEqual([1, 2, 3]);
  expect(now().hits).toHaveLength(10);
});

test('it waits at 20 books, however often the end is reached, until Show more', async () => {
  searchPage.mockImplementation(async (_query: string, page: number) => ({
    hits: five(page),
    total: 49534,
  }));
  await now().search('dune');
  for (let i = 0; i < 10; i++) await now().more();
  expect(searchPage).toHaveBeenCalledTimes(4);
  expect(now()).toMatchObject({ waits: true, done: false, loading: false });
  expect(now().hits).toHaveLength(20);

  await now().showMore();
  for (let i = 0; i < 10; i++) await now().more();
  expect(searchPage).toHaveBeenCalledTimes(8);
  expect(now().hits).toHaveLength(40);

  // A new search starts at 20 again.
  await now().search('emma');
  for (let i = 0; i < 10; i++) await now().more();
  expect(searchPage).toHaveBeenCalledTimes(12);
});

test('pages with only books already listed stop asking at the same place', async () => {
  searchPage.mockImplementation(async () => ({ hits: five(1), total: 49534 }));
  await now().search('dune');
  await now().more();
  expect(searchPage).toHaveBeenCalledTimes(4);
  expect(now().waits).toBe(true);
});

test('it stops at 100 books and says there are more', async () => {
  searchPage.mockImplementation(async (_query: string, page: number) => ({
    hits: five(page),
    total: 49534,
  }));
  await now().search('dune');
  for (let i = 0; i < 25; i++) {
    await now().more();
    await now().showMore();
  }
  expect(searchPage).toHaveBeenCalledTimes(20);
  expect(now()).toMatchObject({ done: true, cut: true });
});

test('nothing found is an end, not a failure', async () => {
  searchPage.mockResolvedValue({ hits: [], total: 0 });
  await now().search('zzz');
  expect(now()).toMatchObject({
    hits: [],
    done: true,
    cut: false,
    error: null,
  });
});

test('with Internet set to Never nothing is sent, also mid-search', async () => {
  await now().search('dune');
  useAppearance.setState({ internet: 'never' });
  searchPage.mockClear();
  await now().more();
  await now().describe('OL1W');
  await now().search('emma');
  expect(searchPage).not.toHaveBeenCalled();
  expect(description).not.toHaveBeenCalled();
});

test('a description is asked for once, and again after a failure', async () => {
  await now().search('dune');
  description.mockRejectedValueOnce(new LookupError('server', 'down'));
  await now().describe('OL1W');
  expect(now().about.OL1W).toBe('failed');
  await now().describe('OL1W');
  await now().describe('OL1W');
  expect(description).toHaveBeenCalledTimes(2);
  expect(now().about.OL1W).toEqual({ text: 'About it.' });
});

test('leaving forgets everything', async () => {
  await now().search('dune');
  now().leave();
  await settle();
  expect(now()).toMatchObject({ asked: null, hits: [], covers: {}, about: {} });
});

describe('the other libraries (2026-12-30)', () => {
  const other = (n: number, over = {}) => ({
    ...hit(n, { workId: null, coverId: null }),
    source: 'dnb',
    facts: {},
    ...over,
  });
  let searchElsewhere: jest.Mock;
  let elsewhereCover: jest.Mock;
  beforeEach(() => {
    searchElsewhere = jest.fn(async () => [
      other(1),
      other(90, { coverHash: 'abc' }),
    ]);
    elsewhereCover = jest.fn(async () => 'data:abc');
    setBookLookup({
      searchPage,
      cover,
      searchElsewhere,
      elsewhereCover,
    } as unknown as BookLookup);
    useOtherLibraries.setState({ told: true });
  });
  afterEach(() => useOtherLibraries.setState({ told: null }));

  test('they are asked by themselves only when Open Library found nothing', async () => {
    await now().search('dune');
    expect(searchElsewhere).not.toHaveBeenCalled();
    searchPage.mockResolvedValue({ hits: [], total: 0 });
    await now().search('grimms');
    await settle();
    expect(searchElsewhere).toHaveBeenCalledWith('grimms');
    expect(now()).toMatchObject({ asking: 'done' });
    expect(now().others).toHaveLength(2);
    expect(now().covers[hitKey(now().others[1]!)]).toBe('data:abc');
  });

  test('a tap asks them once, and leaves out what is listed already', async () => {
    searchPage.mockResolvedValue({
      hits: [hit(1, { workId: null })],
      total: 1,
    });
    await now().search('book');
    await now().lookElsewhere();
    await now().lookElsewhere();
    expect(searchElsewhere).toHaveBeenCalledTimes(1);
    expect(now().others.map(one => one.title)).toEqual(['Book 90']);
    expect(findHit(now(), hitKey(now().others[0]!))).toBe(now().others[0]);
  });

  test('not before the reader was told of them', async () => {
    useOtherLibraries.setState({ told: false });
    searchPage.mockResolvedValue({ hits: [], total: 0 });
    await now().search('grimms');
    expect(searchElsewhere).not.toHaveBeenCalled();
    expect(now().asking).toBe('no');
  });

  test('when none of them answers it says so, and can be tried again', async () => {
    searchElsewhere.mockRejectedValueOnce(new Error('down'));
    await now().search('dune');
    await now().lookElsewhere();
    expect(now().asking).toBe('failed');
    await now().lookElsewhere();
    expect(now().asking).toBe('done');
  });
});
