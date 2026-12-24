// SPDX-License-Identifier: AGPL-3.0-or-later
import { countedBooks, finishedInYear, pileOf } from '../../src/domain/library';
import type { LibraryBook } from '../../src/domain/library';
import { meStats } from '../../src/domain/meStats';
import {
  choosePicks,
  MAX_PICKS,
  pickAsBook,
  pickKey,
  picksMessage,
  planPicks,
  spreadPicks,
} from '../../src/domain/picks';
import type { CatalogPick } from '../../src/domain/picks';
import { GENRES } from '../../src/domain/profiles';

const NOW = Date.UTC(2026, 11, 3, 12);
let counter = 0;
const newId = () => `id${++counter}`;

/** 13 books in every genre, `Genre 1` to `Genre 13`. */
const CATALOG: CatalogPick[] = GENRES.flatMap((genre, g) =>
  Array.from({ length: 13 }, (_, i) => ({
    genre,
    rank: i + 1,
    title: `${genre} ${i + 1}`,
    author: `Author ${g}`,
    isbn: `978000${String(g).padStart(2, '0')}${String(i).padStart(5, '0')}`,
    workId: `OL${g * 100 + i}W`,
    coverId: g * 100 + i + 1,
    totalPages: 300,
  })),
);

const titles = (picks: { title: string }[]) => picks.map(p => p.title);

describe('choosePicks', () => {
  it('takes every book of one genre, best first', () => {
    expect(titles(choosePicks(['Horror'], CATALOG))).toEqual(
      Array.from({ length: 13 }, (_, i) => `Horror ${i + 1}`),
    );
  });

  it('goes round the genres: the first of each, then the second', () => {
    const chosen = titles(
      choosePicks(['Poetry', 'Fantasy', 'Travel'], CATALOG),
    );
    expect(chosen).toHaveLength(39);
    expect(chosen.slice(0, 6)).toEqual([
      'Fantasy 1',
      'Poetry 1',
      'Travel 1',
      'Fantasy 2',
      'Poetry 2',
      'Travel 2',
    ]);
  });

  it('stops at 50, so every genre gets its best', () => {
    const chosen = choosePicks([...GENRES], CATALOG);
    expect(chosen).toHaveLength(MAX_PICKS);
    for (const genre of GENRES)
      expect(
        chosen.filter(p => p.genre === genre).length,
      ).toBeGreaterThanOrEqual(2);
    expect(chosen.every(p => p.rank <= 3)).toBe(true);
  });

  it('counts a book in two genres once', () => {
    const shared = { ...CATALOG[0]!, genre: 'Classics' as const, rank: 1 };
    const catalog = [
      ...CATALOG.filter(p => !(p.genre === 'Classics' && p.rank === 1)),
      shared,
    ];
    const chosen = choosePicks(['Literary', 'Classics'], catalog);
    expect(chosen.filter(p => p.workId === shared.workId)).toHaveLength(1);
    expect(chosen).toHaveLength(25);
  });

  it('uses every genre for a profile with none', () => {
    expect(choosePicks([], CATALOG)).toHaveLength(MAX_PICKS);
  });
});

describe('spreadPicks', () => {
  const shelves = (n: number) => {
    const spread = spreadPicks(choosePicks([...GENRES], CATALOG, n));
    return ['reading', 'finished', 'dnf', 'want'].map(
      status => spread.filter(p => p.status === status).length,
    );
  };

  it('fills Reading now, Finished and Didn’t finish with four each, the rest Want to read', () => {
    expect(shelves(50)).toEqual([4, 4, 4, 38]);
    expect(shelves(13)).toEqual([4, 4, 4, 1]);
    expect(shelves(4)).toEqual([4, 0, 0, 0]);
  });

  it('gives made-up pages inside the book and ratings of 4 to 5, the same each time', () => {
    const spread = spreadPicks(choosePicks([...GENRES], CATALOG));
    for (const pick of spread) {
      const page = pick.page ?? pick.stoppedPage;
      if (page !== undefined) {
        expect(page).toBeGreaterThan(0);
        expect(page).toBeLessThan(pick.totalPages);
      }
      if (pick.rating !== undefined) expect([4, 4.5, 5]).toContain(pick.rating);
    }
    expect(spreadPicks(choosePicks([...GENRES], CATALOG))).toEqual(spread);
  });
});

const PICKS = spreadPicks(choosePicks([...GENRES], CATALOG));

describe('pickAsBook', () => {
  const book = (status: string) =>
    pickAsBook(PICKS.find(p => p.status === status)!, 'b', NOW);

  it('shows progress through the page floor, with its ISBN', () => {
    const reading = PICKS[0]!;
    expect(book('reading')).toMatchObject({
      status: 'reading',
      pageFloor: reading.page,
      totalPages: 300,
      startedAt: NOW,
      finishedAt: null,
      isbn: reading.isbn,
      pick: true,
    });
  });

  it('gives a finished pick its rating and a stopped pick its page', () => {
    const finished = PICKS.find(p => p.status === 'finished')!;
    const stopped = PICKS.find(p => p.status === 'dnf')!;
    expect(book('finished')).toMatchObject({
      status: 'finished',
      rating: finished.rating,
      finishedAt: NOW,
      pageFloor: 0,
    });
    expect(book('dnf')).toMatchObject({
      status: 'dnf',
      stoppedPage: stopped.stoppedPage,
      finishedAt: NOW,
      rating: null,
    });
    expect(book('want')).toMatchObject({
      status: 'want',
      startedAt: null,
      finishedAt: null,
    });
  });
});

describe('planPicks', () => {
  it('adds every pick to an empty library, each with its cover id', () => {
    const plan = planPicks([], PICKS, NOW, newId);
    expect(plan.add).toHaveLength(50);
    expect(plan.already).toBe(0);
    expect(plan.add[0]!.coverId).toBe(PICKS[0]!.coverId);
    expect(new Set(PICKS.map(pickKey)).size).toBe(50);
  });

  it('skips a pick the library has by its ISBN, whatever its title', () => {
    const own: LibraryBook = {
      ...pickAsBook(PICKS[0]!, 'mine', 1),
      title: 'Something else',
      importKey: null,
      pick: undefined,
    };
    expect(planPicks([own], PICKS, NOW, newId).already).toBe(1);
  });

  it('skips a pick already in the library, whatever its pile', () => {
    const own: LibraryBook = {
      ...pickAsBook(PICKS[0]!, 'mine', 1),
      isbn: null,
      title: PICKS[0]!.title.toUpperCase(),
      status: 'finished',
      pick: undefined,
      importKey: null,
    };
    const plan = planPicks([own], PICKS, NOW, newId);
    expect(plan.add).toHaveLength(49);
    expect(plan.already).toBe(1);
  });
});

describe('stats leave picks out', () => {
  const picks = planPicks([], PICKS, NOW, newId).add.map(a => a.book);
  const own: LibraryBook = { ...picks[5]!, id: 'own', pick: undefined };

  it('countedBooks drops only untouched picks', () => {
    expect(countedBooks([...picks, own])).toEqual([own]);
  });

  it('a finished pick is not a book finished this year', () => {
    expect(finishedInYear(picks, [], 2026, 'UTC')).toBe(0);
    expect(finishedInYear([...picks, own], [], 2026, 'UTC')).toBe(1);
  });

  it('Me counts no picks, but the shelves still show them', () => {
    const stats = meStats(picks, [], [], NOW, 'UTC');
    expect(stats).toMatchObject({
      total: 0,
      finishedThisYear: 0,
      reading: 0,
      avgRating: null,
      topRated: [],
    });
    expect(pileOf(picks, 'reading')).toHaveLength(4);
  });
});

test('the question names the genres the picks are curated from', () => {
  expect(picksMessage(['Horror'], 13)).toMatch(
    /^13 books from Horror, to look around with/,
  );
  expect(picksMessage(['Sci-fi', 'Fantasy', 'Horror'], 39)).toMatch(
    /^39 books from Fantasy, Sci-fi and Horror/,
  );
  expect(picksMessage(['Sci-fi', 'Fantasy', 'Horror', 'Poetry'], 50)).toMatch(
    /^50 books from your 4 genres/,
  );
  expect(picksMessage([], 50)).toMatch(/from every genre/);
  expect(picksMessage([...GENRES], 50)).toMatch(/from every genre/);
});
