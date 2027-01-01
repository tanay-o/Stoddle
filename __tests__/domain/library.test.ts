// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  bookFromCircle,
  bookLog,
  bookPage,
  bookStats,
  cleanAnswers,
  editBook,
  finishBook,
  finishSummary,
  finishedInYear,
  furthestLogged,
  isPageIn,
  isValidRating,
  moveBook,
  stopBook,
  tapStar,
  pileOf,
  pilePreview,
  readingTotals,
  restoreRead,
  syncCircleLog,
  titleBy,
  validateLibraryBook,
} from '../../src/domain/library';
import { emptyLog, logSession } from '../../src/domain/stats';
import type { BookRead, LibraryBook } from '../../src/domain/library';
import type { Session } from '../../src/domain/types';

const TZ = 'Europe/London';
const NOW = Date.UTC(2026, 10, 12, 18);
const DAY = 86_400_000;

const session = (
  id: string,
  startPage: number,
  endPage: number,
  minutes: number,
  endedAt: number,
): Session => ({ id, startPage, endPage, minutes, endedAt, source: 'manual' });

describe('library', () => {
  it('rolls a book’s sessions up by week and day, keeping every session', () => {
    const old = session('a', 0, 10, 20, NOW - 70 * DAY);
    const recent = session('b', 10, 30, 40, NOW);
    const log = bookLog([recent, old], TZ);
    expect(log.sessions.map(s => s.id)).toEqual(['a', 'b']);
    expect(log.page).toBe(30);
    expect(log.pageFloor).toBe(0);
    expect(log.weeks['2026-W46']).toEqual({
      minutes: 40,
      pages: 20,
      sessions: 1,
    });
    expect(log.days['2026-11-12']).toBe(40);
  });

  it('starts a book at its floor page when sessions were folded away', () => {
    expect(bookLog([], TZ, { pageFloor: 120 }).page).toBe(120);
    expect(bookLog([session('a', 120, 140, 30, NOW)], TZ, { pageFloor: 120 }).page).toBe(140);
  });

  it('works out one book’s page, progress, pace and finish', () => {
    const stats = bookStats(
      300,
      [session('a', 0, 28, 60, NOW - DAY), session('b', 28, 56, 60, NOW)],
      NOW,
      TZ,
    );
    expect(stats.page).toBe(56);
    expect(stats.progress).toBeCloseTo(56 / 300);
    expect(stats.pace).toBeCloseTo(4);
    expect(stats.speed).toBe(28);
    expect(stats.projectedFinish).toBe('2027-01-12');
  });

  it('totals reading across every book', () => {
    const totals = readingTotals(
      [
        session('a', 0, 20, 30, NOW - DAY),
        session('b', 0, 10, 15, NOW),
        session('c', 20, 40, 25, NOW),
      ],
      NOW,
      TZ,
    );
    expect(totals.minutesThisWeek).toBe(70);
    expect(totals.streak).toBe(2);
    expect(totals.weekly).toHaveLength(8);
    expect(totals.weekly[7]).toEqual({ week: '2026-W46', minutes: 70 });
  });

  it('asks for a title and a whole number of pages, never an author (2026-12-30)', () => {
    expect(
      validateLibraryBook({ title: ' ', author: '', totalPages: 0 }),
    ).toEqual(['TITLE_REQUIRED', 'PAGES_NOT_POSITIVE']);
    expect(
      validateLibraryBook({ title: 'Granta 40', author: '', totalPages: 256 }),
    ).toEqual([]);
    expect(
      validateLibraryBook({ title: 'Dune', author: 'F', totalPages: 1.5 }),
    ).toEqual(['PAGES_NOT_POSITIVE']);
    expect(
      validateLibraryBook({ title: 'Dune', author: 'Frank', totalPages: 896 }),
    ).toEqual([]);
  });

  it('names a book by its author, or alone when it has none', () => {
    expect(titleBy({ title: 'Dune', author: 'Frank Herbert' })).toBe(
      '“Dune” by Frank Herbert',
    );
    expect(titleBy({ title: 'Granta 40', author: ' ' })).toBe('“Granta 40”');
  });

  it('makes a library book from a circle’s book', () => {
    expect(
      bookFromCircle(
        {
          title: 'Dune',
          author: 'Frank Herbert',
          isbn: '9780441172719',
          totalPages: 896,
          wordsPerPage: 275,
          startDate: '2026-11-01',
          targetFinish: '2026-12-01',
        },
        'oxblood',
      ),
    ).toEqual({
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '9780441172719',
      totalPages: 896,
      binding: 'oxblood',
    });
  });
});

describe('syncing a linked book into a circle', () => {
  it('adds new sessions, applies edits and drops deleted ones', () => {
    const a = session('a', 0, 20, 30, NOW - 2 * DAY);
    const b = session('b', 20, 40, 30, NOW - DAY);
    let circle = logSession(emptyLog(), a, NOW, TZ);
    circle = logSession(circle, b, NOW, TZ);
    const editedA = { ...a, endPage: 25 };
    const c = session('c', 40, 60, 20, NOW);
    const synced = syncCircleLog(circle, [editedA, c], NOW, TZ);
    expect(synced.sessions.map(s => s.id)).toEqual(['a', 'c']);
    expect(synced.sessions[0].endPage).toBe(25);
    expect(synced.page).toBe(60);
    expect(synced.weeks['2026-W46']).toEqual({
      minutes: 50,
      pages: 45,
      sessions: 2,
    });
  });

  it('is a no-op when the circle already matches', () => {
    const a = session('a', 0, 20, 30, NOW);
    const circle = logSession(emptyLog(), a, NOW, TZ);
    expect(syncCircleLog(circle, [a], NOW, TZ)).toEqual(circle);
  });

  it('never sends sessions older than the circle keeps', () => {
    const old = session('old', 0, 50, 60, NOW - 70 * DAY);
    const synced = syncCircleLog(emptyLog(), [old], NOW, TZ);
    expect(synced.sessions).toEqual([]);
    expect(synced.weeks).toEqual({});
  });
});

const libraryBook = (
  id: string,
  over: Partial<LibraryBook> = {},
): LibraryBook => ({
  id,
  isbn: null,
  title: id,
  author: 'A',
  totalPages: 200,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  ...over,
});

describe('piles', () => {
  it('lets a book on another pile leave its page count unknown, but not one you read', () => {
    expect(
      validateLibraryBook({
        title: 'D',
        author: 'F',
        totalPages: 0,
        status: 'want',
      }),
    ).toEqual([]);
    expect(
      validateLibraryBook({
        title: 'D',
        author: 'F',
        totalPages: 0,
        status: 'reading',
      }),
    ).toEqual(['PAGES_NOT_POSITIVE']);
    expect(
      validateLibraryBook({
        title: 'D',
        author: 'F',
        totalPages: -1,
        status: 'finished',
      }),
    ).toEqual(['PAGES_NOT_POSITIVE']);
  });

  it('needs the page count before a book goes to Reading', () => {
    expect(
      moveBook(
        libraryBook('a', { status: 'want', totalPages: 0 }),
        'reading',
        NOW,
        0,
      ),
    ).toEqual({
      ok: false,
      error: 'PAGES_NEEDED',
    });
    const moved = moveBook(
      libraryBook('a', { status: 'want' }),
      'reading',
      NOW,
      0,
    );
    expect(moved).toMatchObject({
      ok: true,
      previousRead: null,
      book: { status: 'reading', startedAt: NOW },
    });
  });

  it('dates Finished and Didn’t finish, and keeps the page you stopped on', () => {
    expect(moveBook(libraryBook('a'), 'finished', NOW, 80)).toMatchObject({
      previousRead: null,
      book: { status: 'finished', finishedAt: NOW, stoppedPage: null },
    });
    expect(moveBook(libraryBook('a'), 'dnf', NOW, 80)).toMatchObject({
      previousRead: null,
      book: { status: 'dnf', finishedAt: NOW, stoppedPage: 80 },
    });
  });

  describe('never loses a read when a book moves', () => {
    const finished = libraryBook('a', {
      status: 'finished',
      startedAt: 2,
      finishedAt: 9,
      rating: 4.5,
      review: 'Loved it',
    });
    const stopped = libraryBook('a', {
      status: 'dnf',
      startedAt: 2,
      finishedAt: 9,
      stoppedPage: 80,
      dnfReason: 'Too slow',
    });

    it.each(['reading', 'next', 'want', 'dnf'] as const)(
      'keeps the finish with its rating and review when Finished goes to %s',
      to => {
        const moved = moveBook(finished, to, NOW, 120);
        expect(moved).toMatchObject({
          ok: true,
          previousRead: {
            startedAt: 2,
            finishedAt: 9,
            stoppedPage: null,
            rating: 4.5,
            review: 'Loved it',
          },
          book: { status: to, rating: 4.5, review: 'Loved it' },
        });
      },
    );

    it.each(['reading', 'next', 'want', 'finished'] as const)(
      'keeps the stop date, page and reason when Didn’t finish goes to %s',
      to => {
        expect(moveBook(stopped, to, NOW, 80)).toMatchObject({
          ok: true,
          previousRead: {
            startedAt: 2,
            finishedAt: 9,
            stoppedPage: 80,
            rating: null,
            review: null,
            reason: 'Too slow',
          },
          book: { status: to, dnfReason: null },
        });
      },
    );

    it('keeps the start date when a book goes back to Reading from Want to read or Didn’t finish', () => {
      const shelved = moveBook(
        libraryBook('a', { status: 'reading', startedAt: 2 }),
        'want',
        NOW,
        50,
      );
      expect(shelved).toMatchObject({
        previousRead: null,
        book: { status: 'want', startedAt: 2 },
      });
      if (!shelved.ok) throw new Error('moved');
      expect(moveBook(shelved.book, 'reading', NOW, 50)).toMatchObject({
        book: { status: 'reading', startedAt: 2 },
      });
      expect(moveBook(stopped, 'reading', NOW, 80)).toMatchObject({
        book: { status: 'reading', startedAt: 2, finishedAt: null },
      });
    });

    it('keeps the start date through Reading next, and back to Reading', () => {
      const queued = moveBook(
        libraryBook('a', { status: 'reading', startedAt: 2 }),
        'next',
        NOW,
        50,
      );
      expect(queued).toMatchObject({
        ok: true,
        previousRead: null,
        book: { status: 'next', startedAt: 2, finishedAt: null },
      });
      if (!queued.ok) throw new Error('moved');
      expect(moveBook(queued.book, 'reading', NOW, 50)).toMatchObject({
        book: { status: 'reading', startedAt: 2 },
      });
    });

    it('changes nothing when a book moves to the pile it is on', () => {
      expect(moveBook(finished, 'finished', NOW, 120)).toEqual({
        ok: true,
        previousRead: null,
        book: finished,
      });
      expect(moveBook(stopped, 'dnf', NOW, 120)).toEqual({
        ok: true,
        previousRead: null,
        book: stopped,
      });
    });
  });

  it('keeps an earlier finish when you read a book again', () => {
    const done = libraryBook('a', {
      status: 'finished',
      startedAt: 2,
      finishedAt: 9,
    });
    expect(moveBook(done, 'reading', NOW, 200)).toMatchObject({
      previousRead: { startedAt: 2, finishedAt: 9, stoppedPage: null },
      book: { status: 'reading', startedAt: NOW, finishedAt: null },
    });
  });

  it('lets a re-read be rated again while the first read keeps its rating', () => {
    const done = libraryBook('a', {
      status: 'finished',
      startedAt: 2,
      finishedAt: 9,
      rating: 3,
      review: 'Slow start',
    });
    const again = moveBook(done, 'reading', NOW, 200);
    if (!again.ok) throw new Error('moved');
    expect(again.previousRead).toEqual({
      startedAt: 2,
      finishedAt: 9,
      stoppedPage: null,
      rating: 3,
      review: 'Slow start',
      reason: null,
    });
    const rerated = {
      ...again.book,
      rating: 5,
      review: 'Better the second time',
    };
    expect(moveBook(rerated, 'finished', NOW + 1, 200)).toMatchObject({
      previousRead: null,
      book: { status: 'finished', rating: 5, review: 'Better the second time' },
    });
  });

  it('sorts a pile newest first and shows 10 of it', () => {
    const books = [
      libraryBook('old', { status: 'finished', finishedAt: 5 }),
      libraryBook('new', { status: 'finished', finishedAt: 9 }),
      libraryBook('w1', { status: 'want', addedAt: 3 }),
      libraryBook('w2', { status: 'want', addedAt: 7 }),
    ];
    expect(pileOf(books, 'finished').map(b => b.id)).toEqual(['new', 'old']);
    expect(pileOf(books, 'want').map(b => b.id)).toEqual(['w2', 'w1']);
    const many = Array.from({ length: 13 }, (_, i) =>
      libraryBook(`b${i}`, { status: 'want', addedAt: i }),
    );
    const preview = pilePreview(pileOf(many, 'want'));
    expect(preview.shown).toHaveLength(10);
    expect(preview.shown[0].id).toBe('b12');
    expect(preview.more).toBe(3);
  });
});

describe('finishing a book', () => {
  it('takes half stars from 0.5 to 5, or none', () => {
    for (const ok of [null, 0.5, 1, 3.5, 5])
      expect(isValidRating(ok)).toBe(true);
    for (const bad of [0, 0.25, 5.5, -1, 4.2, NaN])
      expect(isValidRating(bad)).toBe(false);
    expect(cleanAnswers({ rating: 4.2, review: '  ' })).toEqual({
      rating: null,
      review: null,
    });
    expect(cleanAnswers({ rating: 4.5, review: ' Lovely. ' })).toEqual({
      rating: 4.5,
      review: 'Lovely.',
    });
  });

  it('a tap gives a star whole, the next tap halves it, the next makes it whole', () => {
    expect(tapStar(null, 4)).toBe(4);
    expect(tapStar(4, 4)).toBe(3.5);
    expect(tapStar(3.5, 4)).toBe(4);
    expect(tapStar(4.5, 5)).toBe(5);
    expect(tapStar(2, 4)).toBe(4);
    expect(tapStar(1, 1)).toBe(0.5);
  });

  it('moves a book you are reading to Finished, dated now, with your answers', () => {
    const done = finishBook(
      libraryBook('a', { startedAt: NOW - 3 * DAY }),
      { rating: 4.5, review: 'Loved it' },
      NOW,
      200,
    );
    expect(done.previousRead).toBeNull();
    expect(done.book).toMatchObject({
      status: 'finished',
      finishedAt: NOW,
      startedAt: NOW - 3 * DAY,
      rating: 4.5,
      review: 'Loved it',
    });
  });

  it('rating a finished book again keeps its finish date', () => {
    const finished = libraryBook('a', {
      status: 'finished',
      finishedAt: NOW - 10 * DAY,
      rating: 3,
    });
    const done = finishBook(finished, { rating: 4, review: null }, NOW, 200);
    expect(done.previousRead).toBeNull();
    expect(done.book.finishedAt).toBe(NOW - 10 * DAY);
    expect(done.book.rating).toBe(4);
  });

  it('finishing a book you stopped keeps the stop, with its own rating', () => {
    const stopped = libraryBook('a', {
      status: 'dnf',
      startedAt: NOW - 20 * DAY,
      finishedAt: NOW - 10 * DAY,
      stoppedPage: 80,
      rating: 2,
      review: 'Slow',
      dnfReason: 'Lost interest',
    });
    const done = finishBook(stopped, { rating: 4, review: 'Better' }, NOW, 200);
    expect(done.previousRead).toEqual({
      startedAt: NOW - 20 * DAY,
      finishedAt: NOW - 10 * DAY,
      stoppedPage: 80,
      rating: 2,
      review: 'Slow',
      reason: 'Lost interest',
    });
    expect(done.book).toMatchObject({
      status: 'finished',
      finishedAt: NOW,
      stoppedPage: null,
      rating: 4,
      review: 'Better',
    });
  });

  it('sums up this read only: days, pages, minutes and sessions', () => {
    const book = libraryBook('a', {
      status: 'finished',
      startedAt: NOW - 2 * DAY,
      finishedAt: NOW,
      rating: 5,
    });
    const sessions = [
      session('old', 0, 50, 60, NOW - 30 * DAY),
      session('s1', 0, 120, 90, NOW - 2 * DAY),
      session('s2', 120, 200, 45, NOW - 1000),
    ];
    expect(finishSummary(book, sessions, NOW, TZ)).toEqual({
      startedOn: '2026-11-10',
      finishedOn: '2026-11-12',
      days: 3,
      pages: 200,
      minutes: 135,
      sessions: 2,
      rating: 5,
    });
  });

  it('starts the summary at the first session when the start is not known', () => {
    const book = libraryBook('a', { status: 'finished', finishedAt: NOW });
    const summary = finishSummary(
      book,
      [session('s1', 0, 20, 30, NOW - DAY)],
      NOW,
      TZ,
    );
    expect(summary.startedOn).toBe('2026-11-11');
    expect(summary.days).toBe(2);
    const none = finishSummary(book, [], NOW, TZ);
    expect(none).toMatchObject({ startedOn: null, days: null, sessions: 0 });
  });
});

describe('stopping a book', () => {
  it('dates it now at the page you reached, with why', () => {
    const done = stopBook(
      libraryBook('a', { startedAt: NOW - DAY }),
      ' Too slow ',
      NOW,
      80,
    );
    expect(done.previousRead).toBeNull();
    expect(done.book).toMatchObject({
      status: 'dnf',
      finishedAt: NOW,
      stoppedPage: 80,
      startedAt: NOW - DAY,
      dnfReason: 'Too slow',
    });
    expect(
      stopBook(libraryBook('a'), '   ', NOW, 80).book.dnfReason,
    ).toBeNull();
  });

  it('a new reason on a stopped book keeps its date and page', () => {
    const stopped = libraryBook('a', {
      status: 'dnf',
      finishedAt: NOW - DAY,
      stoppedPage: 40,
      dnfReason: 'Maybe later',
    });
    const done = stopBook(stopped, 'Not for me', NOW, 90);
    expect(done.previousRead).toBeNull();
    expect(done.book).toMatchObject({
      finishedAt: NOW - DAY,
      stoppedPage: 40,
      dnfReason: 'Not for me',
    });
  });

  it('stopping a finished book keeps the finish, and a later finish keeps the stop', () => {
    const finished = libraryBook('a', {
      status: 'finished',
      finishedAt: NOW - 9 * DAY,
      rating: 4,
    });
    const stopped = stopBook(finished, 'Lost interest', NOW - DAY, 50);
    expect(stopped.previousRead).toMatchObject({
      finishedAt: NOW - 9 * DAY,
      stoppedPage: null,
      rating: 4,
      reason: null,
    });
    const again = finishBook(
      stopped.book,
      { rating: 4, review: null },
      NOW,
      200,
    );
    expect(again.previousRead).toMatchObject({
      finishedAt: NOW - DAY,
      stoppedPage: 50,
      reason: 'Lost interest',
    });
    expect(again.book.dnfReason).toBeNull();
  });
});

describe('the yearly goal', () => {
  const at = (iso: string) => Date.parse(iso);
  const read = (
    bookId: string,
    finishedAt: number,
    stoppedPage: number | null = null,
  ) => ({
    bookId,
    startedAt: null,
    finishedAt,
    stoppedPage,
    rating: null,
    review: null,
    reason: null,
  });

  it('counts books on Finished and earlier finished reads in the year, not stops', () => {
    const books = [
      libraryBook('a', {
        status: 'finished',
        finishedAt: at('2026-03-01T12:00Z'),
      }),
      libraryBook('b', {
        status: 'finished',
        finishedAt: at('2025-12-30T12:00Z'),
      }),
      libraryBook('c', { status: 'dnf', finishedAt: at('2026-04-01T12:00Z') }),
      libraryBook('d', { status: 'reading' }),
    ];
    const reads = [
      read('d', at('2026-01-05T12:00Z')),
      read('a', at('2026-02-01T12:00Z')),
      read('c', at('2026-02-10T12:00Z'), 50),
      read('b', at('2024-06-01T12:00Z')),
    ];
    expect(finishedInYear(books, reads, 2026, TZ)).toBe(3);
    expect(finishedInYear(books, reads, 2025, TZ)).toBe(1);
  });

  it('counts a read that matches the book’s own finish once', () => {
    const finishedAt = at('2026-03-01T12:00Z');
    expect(
      finishedInYear(
        [libraryBook('a', { status: 'finished', finishedAt })],
        [read('a', finishedAt)],
        2026,
        TZ,
      ),
    ).toBe(1);
  });

  it('places a finish late on 31 December in the year of your own time zone', () => {
    const lateNewYearsEve = at('2026-12-31T23:30Z');
    const books = [
      libraryBook('a', { status: 'finished', finishedAt: lateNewYearsEve }),
    ];
    expect(finishedInYear(books, [], 2026, 'America/New_York')).toBe(1);
    expect(finishedInYear(books, [], 2027, 'Asia/Kolkata')).toBe(1);
  });
});

describe('a mis-tap off Finished', () => {
  const firstRead: BookRead = {
    startedAt: 2,
    finishedAt: 9,
    stoppedPage: null,
    rating: 4.5,
    review: 'Loved it',
    reason: null,
  };
  const finished = libraryBook('a', {
    status: 'finished',
    startedAt: 2,
    finishedAt: 9,
    rating: 4.5,
    review: 'Loved it',
  });

  it.each(['want', 'dnf'] as const)(
    'puts the finish back when the book goes Finished, %s, Finished',
    pile => {
      const moved = moveBook(finished, pile, NOW, 120);
      if (!moved.ok) throw new Error('moved');
      expect(moved.previousRead).toEqual(firstRead);
      const back = restoreRead(moved.book, [firstRead], []);
      expect(back?.restored).toEqual(firstRead);
      expect(back?.book).toEqual(finished);
      expect(back?.previousRead).toEqual(
        pile === 'dnf'
          ? { ...firstRead, finishedAt: NOW, stoppedPage: 120, reason: null }
          : null,
      );
    },
  );

  it('does not when a new read was started or a session was logged since', () => {
    const shelved = libraryBook('a', { status: 'want', startedAt: 2 });
    expect(
      restoreRead({ ...shelved, startedAt: 50 }, [firstRead], []),
    ).toBeNull();
    expect(
      restoreRead(shelved, [firstRead], [session('s', 0, 10, 5, 20)]),
    ).toBeNull();
    expect(
      restoreRead({ ...shelved, status: 'reading' }, [firstRead], []),
    ).toBeNull();
    expect(
      restoreRead(shelved, [{ ...firstRead, stoppedPage: 80 }], []),
    ).toBeNull();
    expect(restoreRead(shelved, [], [])).toBeNull();
  });
});

describe('editing a book', () => {
  const kept = libraryBook('a', {
    isbn: '9780441172719',
    status: 'finished',
    startedAt: 2,
    finishedAt: 9,
    rating: 4,
    review: 'Good',
    importKey: '9780441172719',
    pageFloor: 12,
  });

  it('changes only the title, author, pages and binding', () => {
    const edited = editBook(
      kept,
      {
        title: ' Dune ',
        author: ' Frank Herbert ',
        totalPages: 604,
        binding: 'moss',
      },
      200,
    );
    expect(edited).toEqual({
      ok: true,
      book: {
        ...kept,
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 604,
        binding: 'moss',
      },
    });
  });

  it('refuses a page count below the page you reached, or none for a book you read', () => {
    const edit = { title: 'A', author: 'B', totalPages: 150, binding: null };
    expect(editBook(kept, edit, 200)).toEqual({
      ok: false,
      errors: ['PAGES_BELOW_REACHED'],
    });
    expect(editBook(kept, { ...edit, totalPages: 200 }, 200).ok).toBe(true);
    expect(editBook(kept, { ...edit, totalPages: 0 }, 0).ok).toBe(true);
    expect(
      editBook(libraryBook('r'), { ...edit, title: ' ', totalPages: 0 }, 0),
    ).toEqual({ ok: false, errors: ['TITLE_REQUIRED', 'PAGES_NOT_POSITIVE'] });
  });
  it('takes a typed ISBN as ISBN-13, clears it when empty, and keeps dates and pages (2026-12-16)', () => {
    const edit = { title: 'Dune', author: 'F', totalPages: 604, binding: null };
    const typed = editBook(kept, { ...edit, isbn: '0-441-01359-7' }, 200);
    expect(typed).toEqual({
      ok: true,
      book: expect.objectContaining({
        isbn: '9780441013593',
        startedAt: 2,
        finishedAt: 9,
        rating: 4,
        pageFloor: 12,
      }),
    });
    const cleared = editBook(kept, { ...edit, isbn: ' ' }, 200);
    expect(cleared.ok && cleared.book.isbn).toBeNull();
    const kept13 = editBook(kept, edit, 200);
    expect(kept13.ok && kept13.book.isbn).toBe('9780441172719');
    expect(editBook(kept, { ...edit, isbn: '1234' }, 200)).toEqual({
      ok: false,
      errors: ['ISBN_INVALID'],
    });
  });
  it('takes a typed Open Library ID or link, clears it when empty, keeps it when left out', () => {
    const edit = { title: 'Dune', author: 'F', totalPages: 604, binding: null };
    const withId = { ...kept, olWork: 'OL893415W' };
    const typed = editBook(kept, { ...edit, olWork: 'https://openlibrary.org/works/OL1W/X' }, 200);
    expect(typed.ok && typed.book.olWork).toBe('OL1W');
    const cleared = editBook(withId, { ...edit, olWork: '' }, 200);
    expect(cleared.ok && cleared.book.olWork).toBeNull();
    const same = editBook(withId, edit, 200);
    expect(same.ok && same.book.olWork).toBe('OL893415W');
    expect(editBook(kept, { ...edit, olWork: 'Dune' }, 200)).toEqual({
      ok: false,
      errors: ['OL_WORK_INVALID'],
    });
  });
});

describe('the page you say you are on (1.1)', () => {
  const tooFar = session('a', 400, 883, 60, NOW - DAY);
  const back = { pageFloor: 0, pageSet: 402, pageSetAt: NOW };

  it('is the furthest page logged until you set one', () => {
    expect(bookPage({ pageFloor: 0 }, [tooFar])).toBe(883);
  });

  it('goes back past a log that went too far, and keeps the log', () => {
    expect(bookPage(back, [tooFar])).toBe(402);
    const log = bookLog([tooFar], TZ, back);
    expect(log.page).toBe(402);
    expect(log.sessions).toEqual([tooFar]);
    expect(
      bookStats(883, [tooFar], NOW, TZ, back).progress,
    ).toBeCloseTo(402 / 883);
  });

  it('goes on from there with the sessions logged after', () => {
    const next = session('b', 402, 430, 30, NOW + 1);
    expect(bookPage(back, [tooFar, next])).toBe(430);
  });

  it('can be lower than the folded-away reading, down to 0', () => {
    expect(
      bookPage({ pageFloor: 120, pageSet: 0, pageSetAt: NOW }, []),
    ).toBe(0);
  });

  it('is a whole page of the book', () => {
    expect(isPageIn(0, 300)).toBe(true);
    expect(isPageIn(300, 300)).toBe(true);
    expect(isPageIn(301, 300)).toBe(false);
    expect(isPageIn(-1, 300)).toBe(false);
    expect(isPageIn(1.5, 300)).toBe(false);
    expect(isPageIn(0, 0)).toBe(false);
  });

  it('never lets the book get shorter than a page you logged', () => {
    expect(furthestLogged(back, [tooFar])).toBe(883);
    expect(furthestLogged({ pageFloor: 120 }, [])).toBe(120);
    expect(
      furthestLogged({ pageFloor: 120, pageSet: 10, pageSetAt: NOW }, []),
    ).toBe(10);
  });

  it('starts a re-read at 0, and leaves a book picked up again where it was', () => {
    const finished = libraryBook('a', { status: 'finished', finishedAt: 5 });
    expect(moveBook(finished, 'reading', NOW, 200)).toMatchObject({
      book: { pageSet: 0, pageSetAt: NOW },
    });
    const stopped = moveBook(
      libraryBook('a', { status: 'dnf', finishedAt: 5, stoppedPage: 50 }),
      'reading',
      NOW,
      50,
    );
    expect(stopped.ok && stopped.book.pageSet).toBeUndefined();
  });

  it('reaches a linked circle, where the sessions stay too', () => {
    const circle = logSession(emptyLog(), tooFar, NOW, TZ);
    const synced = syncCircleLog(circle, [tooFar], NOW, TZ, back);
    expect(synced.page).toBe(402);
    expect(synced.sessions).toEqual([tooFar]);
    expect(syncCircleLog(synced, [tooFar], NOW, TZ, back)).toEqual(synced);
  });
});
