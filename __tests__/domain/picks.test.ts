// SPDX-License-Identifier: AGPL-3.0-or-later
import { matchLibraryBook } from '../../src/domain/circleBooks';
import {
  countedBooks,
  finishedInYear,
  picksShelf,
  pileOf,
} from '../../src/domain/library';
import { matchScan } from '../../src/domain/loans';
import type { LibraryBook } from '../../src/domain/library';
import { meStats } from '../../src/domain/meStats';
import {
  MAX_PICKS,
  MIN_PICKS,
  awaitsCover,
  choosePicks,
  onPicksShelf,
  pickAsBook,
  pickKey,
  picksFrom,
  placePicks,
  planPicks,
  quotedPick,
} from '../../src/domain/picks';
import { QUOTED_PICKS } from '../../src/domain/quotedPicks';
import type { QuotedPick } from '../../src/domain/quotedPicks';
import { GENRES } from '../../src/domain/profiles';

const NOW = Date.UTC(2026, 11, 3, 12);
let counter = 0;
const newId = () => `id${++counter}`;

/** Three books in every genre. */
const CATALOG: QuotedPick[] = GENRES.flatMap((genre, g) =>
  Array.from({ length: 3 }, (_, i) => ({
    genres: [genre],
    title: `${genre} ${i + 1}`,
    author: `Author ${g}`,
    isbn: `978000${String(g).padStart(2, '0')}${String(i).padStart(5, '0')}`,
    workId: `OL${g * 100 + i}W`,
    coverId: g * 100 + i + 1,
    totalPages: 300,
    quote: 'A line.',
    where: 'Chapter 1',
    at: 0.5,
    gutenberg: 1,
  })),
);

const titles = (picks: { title: string }[]) => picks.map(p => p.title);

describe('choosePicks', () => {
  it("goes round the reader's genres, then fills up to 14 from the others", () => {
    const chosen = titles(choosePicks(['Poetry', 'Fantasy'], CATALOG));
    expect(chosen.slice(0, 6)).toEqual([
      'Fantasy 1',
      'Poetry 1',
      'Fantasy 2',
      'Poetry 2',
      'Fantasy 3',
      'Poetry 3',
    ]);
    expect(chosen).toHaveLength(MIN_PICKS);
    expect(new Set(chosen).size).toBe(MIN_PICKS);
  });

  it('stops at 27', () => {
    expect(MAX_PICKS).toBe(27);
    expect(choosePicks([...GENRES], CATALOG)).toHaveLength(MAX_PICKS);
    expect(choosePicks([], CATALOG)).toHaveLength(MAX_PICKS);
  });

  it('counts a book in two genres once', () => {
    const both = { ...CATALOG[0]!, genres: ['Fantasy', 'Poetry'] as const };
    const chosen = choosePicks(['Fantasy', 'Poetry'], [both, ...CATALOG]);
    expect(chosen.filter(p => p === both)).toHaveLength(1);
  });

  it('gives 14 to 27 real books for any one genre, and for all', () => {
    for (const genres of [[], [...GENRES], ...GENRES.map(genre => [genre])]) {
      const count = choosePicks(genres).length;
      expect(count).toBeGreaterThanOrEqual(MIN_PICKS);
      expect(count).toBeLessThanOrEqual(MAX_PICKS);
    }
  });
});

test('every book has its line, place, ID, ISBN and cover', () => {
  for (const pick of QUOTED_PICKS) {
    expect(pick.quote.trim()).toBe(pick.quote);
    expect(pick.quote.length).toBeGreaterThan(10);
    expect(pick.where).not.toBe('');
    expect(pick.at).toBeGreaterThan(0);
    expect(pick.at).toBeLessThan(1);
    expect(pick.genres.length).toBeGreaterThan(0);
    expect(pick.workId).toMatch(/^OL\d+W$/);
    expect(pick.isbn).toMatch(/^97[89]\d{10}$/);
    expect(pick.coverId).toBeGreaterThan(0);
    expect(pick.totalPages).toBeGreaterThan(0);
  }
  expect(new Set(QUOTED_PICKS.map(pickKey)).size).toBe(QUOTED_PICKS.length);
});

describe('placePicks', () => {
  const shelves = (n: number) => {
    const placed = placePicks(CATALOG.slice(0, n), 'spread');
    return ['reading', 'finished', 'dnf', 'want'].map(
      status => placed.filter(p => p.status === status).length,
    );
  };

  it('spreads up to four on each shelf, the rest on Want to read', () => {
    expect(shelves(14)).toEqual([4, 4, 4, 2]);
    expect(shelves(27)).toEqual([4, 4, 4, 15]);
  });

  it('starts none on their own shelf', () => {
    const placed = placePicks(CATALOG.slice(0, 14), 'shelf');
    expect(placed.every(p => p.status === 'want')).toBe(true);
    expect(placed.some(p => p.page || p.rating || p.stoppedPage)).toBe(false);
  });

  it('gives made-up pages inside the book and ratings of 4 to 5, the same each time', () => {
    const placed = placePicks(CATALOG, 'spread');
    for (const pick of placed) {
      const page = pick.page ?? pick.stoppedPage;
      if (page !== undefined) {
        expect(page).toBeGreaterThan(0);
        expect(page).toBeLessThan(pick.totalPages);
      }
      if (pick.rating !== undefined) expect([4, 4.5, 5]).toContain(pick.rating);
    }
    expect(placePicks(CATALOG, 'spread')).toEqual(placed);
  });
});

const PICKS = placePicks(choosePicks([...GENRES], CATALOG), 'spread');

describe('pickAsBook', () => {
  const book = (status: string) =>
    pickAsBook(PICKS.find(p => p.status === status)!, 'b', NOW, 'spread');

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
      stoddle: 'spread',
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
    const plan = planPicks([], PICKS, NOW, newId, 'spread');
    expect(plan.add).toHaveLength(27);
    expect(plan.already).toBe(0);
    expect(plan.add[0]!.coverId).toBe(PICKS[0]!.coverId);
    expect(new Set(PICKS.map(pickKey)).size).toBe(27);
  });

  it('skips a pick the library has by its ISBN, whatever its title', () => {
    const own: LibraryBook = {
      ...pickAsBook(PICKS[0]!, 'mine', 1, 'spread'),
      title: 'Something else',
      importKey: null,
      pick: undefined,
    };
    expect(planPicks([own], PICKS, NOW, newId, 'spread').already).toBe(1);
  });

  it('skips a pick already in the library, whatever its pile', () => {
    const own: LibraryBook = {
      ...pickAsBook(PICKS[0]!, 'mine', 1, 'spread'),
      isbn: null,
      title: PICKS[0]!.title.toUpperCase(),
      status: 'finished',
      pick: undefined,
      importKey: null,
    };
    const plan = planPicks([own], PICKS, NOW, newId, 'spread');
    expect(plan.add).toHaveLength(26);
    expect(plan.already).toBe(1);
  });
});

describe('stats leave picks out', () => {
  const picks = planPicks([], PICKS, NOW, newId, 'spread').add.map(a => a.book);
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

describe('a pick stays a pick', () => {
  const made = pickAsBook(
    placePicks([QUOTED_PICKS[0]!], 'shelf')[0]!,
    'p',
    NOW,
    'shelf',
  );

  it('is on its own shelf until it is started or moved, and not on Want to read', () => {
    expect(onPicksShelf(made)).toBe(true);
    expect(pileOf([made], 'want')).toEqual([]);
    expect(picksShelf([made])).toEqual([made]);
    expect(onPicksShelf({ ...made, status: 'reading' })).toBe(false);
    expect(pileOf([{ ...made, stoddle: 'spread' }], 'want')).toHaveLength(1);
  });

  it("keeps its line once it is read; the reader's own copy has none", () => {
    expect(quotedPick({ stoddle: 'spread', importKey: made.importKey })).toBe(
      QUOTED_PICKS[0],
    );
    expect(quotedPick({ ...made, stoddle: undefined })).toBeNull();
    expect(quotedPick(null)).toBeNull();
  });

  it('waits for its cover before it shows', () => {
    expect(awaitsCover(made, {})).toBe(true);
    expect(awaitsCover(made, { p: 'data:' })).toBe(false);
    expect(awaitsCover({ ...made, pick: undefined }, {})).toBe(false);
  });

  it('is never lent, and never taken for the copy that was scanned or is in a circle', () => {
    const { isbn, title, author, totalPages } = made;
    expect(matchScan([made], isbn!, title, author).kind).toBe('new');
    expect(
      matchLibraryBook([made], [], null, {
        title,
        author,
        isbn: isbn!,
        totalPages,
      }),
    ).toBeNull();
  });
});

test('says truthfully which genres the books are from', () => {
  const all = (genres: string[]) =>
    CATALOG.filter(p => p.genres.some(g => genres.includes(g)));
  expect(picksFrom(['Horror'], all(['Horror']))).toBe(
    'Chosen for you from Horror, which you like.',
  );
  expect(picksFrom(['Poetry', 'Fantasy'], all(['Poetry', 'Fantasy']))).toBe(
    'Chosen for you from Fantasy and Poetry, which you like.',
  );
  expect(picksFrom(['Horror'], choosePicks(['Horror'], CATALOG))).toBe(
    '3 are from Horror, which you like. The others are from other genres.',
  );
  // A genre with no book among them isn't named.
  expect(picksFrom(['Horror', 'Poetry'], all(['Horror']))).toBe(
    'Chosen for you from Horror, which you like.',
  );
  const four = ['Sci-fi', 'Fantasy', 'Horror', 'Poetry'];
  expect(picksFrom(four, all(four))).toBe(
    'Chosen for you from 4 of the genres you like.',
  );
  expect(picksFrom([], CATALOG)).toBe(
    'Books from many genres, to start you off.',
  );
});
