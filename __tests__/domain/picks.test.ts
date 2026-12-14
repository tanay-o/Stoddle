// SPDX-License-Identifier: AGPL-3.0-or-later
import { countedBooks, finishedInYear, pileOf } from '../../src/domain/library';
import type { LibraryBook } from '../../src/domain/library';
import { meStats } from '../../src/domain/meStats';
import {
  pickAsBook,
  pickKey,
  planPicks,
  STODDLE_PICKS,
} from '../../src/domain/picks';

const NOW = Date.UTC(2026, 11, 3, 12);
let counter = 0;
const newId = () => `id${++counter}`;

describe('STODDLE_PICKS', () => {
  it('has 17 books: 4 reading, 5 want to read, 4 finished, 4 stopped', () => {
    const count = (status: string) =>
      STODDLE_PICKS.filter(p => p.status === status).length;
    expect(STODDLE_PICKS).toHaveLength(17);
    expect([
      count('reading'),
      count('want'),
      count('finished'),
      count('dnf'),
    ]).toEqual([4, 5, 4, 4]);
  });

  it('has no two picks alike, and every one names a cover', () => {
    expect(new Set(STODDLE_PICKS.map(pickKey)).size).toBe(17);
    expect(new Set(STODDLE_PICKS.map(p => p.coverId)).size).toBe(17);
  });

  it('keeps every page inside its book', () => {
    for (const pick of STODDLE_PICKS) {
      const page = pick.page ?? pick.stoppedPage ?? 0;
      expect(page).toBeLessThan(pick.totalPages);
    }
  });
});

describe('pickAsBook', () => {
  const book = (title: string) =>
    pickAsBook(STODDLE_PICKS.find(p => p.title === title)!, 'b', NOW);

  it('shows progress through the page floor, with no ISBN', () => {
    const dune = book('Dune');
    expect(dune).toMatchObject({
      status: 'reading',
      pageFloor: 288,
      totalPages: 688,
      startedAt: NOW,
      finishedAt: null,
      isbn: null,
      pick: true,
    });
  });

  it('gives a finished pick its rating and a stopped pick its page', () => {
    expect(book('Frankenstein')).toMatchObject({
      status: 'finished',
      rating: 5,
      finishedAt: NOW,
      pageFloor: 0,
    });
    expect(book('Infinite Jest')).toMatchObject({
      status: 'dnf',
      stoppedPage: 205,
      finishedAt: NOW,
      rating: null,
    });
    expect(book('Catch-22')).toMatchObject({
      status: 'want',
      startedAt: null,
      finishedAt: null,
    });
  });
});

describe('planPicks', () => {
  it('adds every pick to an empty library, each with its cover id', () => {
    const plan = planPicks([], STODDLE_PICKS, NOW, newId);
    expect(plan.add).toHaveLength(17);
    expect(plan.already).toBe(0);
    expect(plan.add[0]!.coverId).toBe(STODDLE_PICKS[0]!.coverId);
  });

  it('skips a pick already in the library, whatever its pile', () => {
    const own: LibraryBook = {
      ...pickAsBook(STODDLE_PICKS[0]!, 'mine', 1),
      title: 'DUNE',
      status: 'finished',
      pick: undefined,
      importKey: null,
    };
    const plan = planPicks([own], STODDLE_PICKS, NOW, newId);
    expect(plan.add).toHaveLength(16);
    expect(plan.already).toBe(1);
  });
});

describe('stats leave picks out', () => {
  const picks = planPicks([], STODDLE_PICKS, NOW, newId).add.map(a => a.book);
  const own: LibraryBook = { ...picks[9]!, id: 'own', pick: undefined };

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
