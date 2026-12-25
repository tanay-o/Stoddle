// SPDX-License-Identifier: AGPL-3.0-or-later
import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { insertBook, putCover } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { NOT_FOUND_PAUSE_MS } from '../../src/domain/coverStatus';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import {
  attachMissingCovers,
  clearCoverTries,
  COVER_RETRY_DELAYS_MS,
  stopCoverRetries,
  sweepCovers,
  useLibrary,
} from '../../src/stores/library';
import { useIdentity } from '../../src/stores/identity';
import { useOnboardingDraft } from '../../src/stores/onboardingDraft';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const base: LibraryBook = {
  id: 'b1',
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: 'oxblood',
  status: 'want',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
};

let db: Db;
let asked: string[];

function lookup(answer: (title: string) => Promise<string | null>) {
  asked = [];
  setBookLookup({
    coverFor: async (book: { title: string }) => {
      asked.push(book.title);
      return answer(book.title);
    },
  } as unknown as BookLookup);
}

const library = () => useLibrary.getState();

beforeEach(async () => {
  // A phone that is set up: during setup covers wait (below).
  useIdentity.setState({ phase: 'ready' });
  useAppearance.setState({ internet: 'ask' });
  clearCoverTries();
  db = await migratedMemoryDb();
  await insertBook(db, base);
  await insertBook(db, {
    ...base,
    id: 'b2',
    isbn: null,
    title: 'Persuasion',
    author: 'Jane Austen',
  });
  await insertBook(db, {
    ...base,
    id: 'b3',
    isbn: null,
    title: 'Emma',
    author: 'Jane Austen',
  });
  await putCover(db, 'b3', 'data:image/jpeg;base64,MINE');
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  await library().refresh();
  lookup(async title => `data:image/jpeg;base64,${title}`);
});

test('a book with no cover gets one; one that has a cover is not looked up', async () => {
  expect(
    library()
      .booksWithoutCover()
      .map(b => b.id)
      .sort(),
  ).toEqual(['b1', 'b2']);
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 2,
    missing: 0,
  });
  expect(asked.sort()).toEqual(['Middlemarch', 'Persuasion']);
  expect(library().covers.b1).toBe('data:image/jpeg;base64,Middlemarch');
  expect(library().covers.b3).toBe('data:image/jpeg;base64,MINE');
  // Kept for good.
  await library().refresh();
  expect(library().covers.b2).toBe('data:image/jpeg;base64,Persuasion');
});

test('a cover added while the lookup ran is kept, not replaced', async () => {
  lookup(async title => {
    useLibrary.setState(state => ({
      covers: { ...state.covers, b1: 'data:image/jpeg;base64,PHOTO' },
    }));
    return `data:image/jpeg;base64,${title}`;
  });
  await library().fetchMissingCovers();
  expect(library().covers.b1).toBe('data:image/jpeg;base64,PHOTO');
});

test('a book Open Library has no cover for waits, until Find missing covers asks again', async () => {
  lookup(async () => null);
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: 2,
  });
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: 0,
  });
  expect(asked).toHaveLength(2);
  clearCoverTries();
  lookup(async title => `data:image/jpeg;base64,${title}`);
  expect((await library().fetchMissingCovers()).fetched).toBe(2);
});

test('a refused book goes on to the next, whose ISBN cover may still come; busy ends the run', async () => {
  lookup(async () => {
    throw new TypeError('Network request failed');
  });
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: 0,
  });
  expect(asked).toHaveLength(2);
  lookup(async () => {
    throw new LookupError('busy', 'Open Library answered 429');
  });
  await library().fetchMissingCovers();
  expect(asked).toHaveLength(1);
  lookup(async title => `data:image/jpeg;base64,${title}`);
  expect((await library().fetchMissingCovers()).fetched).toBe(2);
});

test('a reached ISBN covers limit says so on the book, and the run goes on (2026-12-16)', async () => {
  lookup(async () => {
    throw new LookupError('busy', 'covers by ISBN', 'isbnLimit');
  });
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: 0,
  });
  expect(asked).toHaveLength(2);
  expect(library().coverOutcomes).toEqual({
    b1: 'isbnLimited',
    b2: 'isbnLimited',
  });
  // Not "not found": they are tried again.
  expect(library().booksWithoutCover()).toHaveLength(2);
});

test("Open Library's request limit says so, and ends the run", async () => {
  lookup(async () => {
    throw new LookupError('busy', 'Open Library answered 429', 'limit');
  });
  await library().fetchMissingCovers();
  expect(asked).toHaveLength(1);
  expect(Object.values(library().coverOutcomes)).toEqual(['limited']);
});

test('books with an ISBN are asked about together, then their covers by id (2026-12-16)', async () => {
  const findMany = jest.fn(async (isbns: string[]) =>
    Object.fromEntries(
      isbns.map(isbn => [
        isbn,
        { title: 'Middlemarch', author: '', totalPages: null, coverId: 42 },
      ]),
    ),
  );
  const cover = jest.fn(async () => 'data:image/jpeg;base64,BYID');
  asked = [];
  setBookLookup({
    findMany,
    cover,
    coverFor: async (book: { title: string }) => {
      asked.push(book.title);
      return `data:image/jpeg;base64,${book.title}`;
    },
  } as unknown as BookLookup);
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 2,
    missing: 0,
  });
  expect(findMany).toHaveBeenCalledWith(['9780141439549']);
  expect(cover).toHaveBeenCalledWith(42);
  expect(library().covers.b1).toBe('data:image/jpeg;base64,BYID');
  // Only the book without an ISBN goes book by book.
  expect(asked).toEqual(['Persuasion']);
});

describe('sweepCovers (2026-12-15)', () => {
  const flush = () => new Promise<void>(r => setImmediate(r));

  beforeEach(() => {
    useAppearance.setState({ internet: 'always' });
  });
  afterEach(() => {
    stopCoverRetries();
    jest.useRealTimers();
  });

  test('runs at launch, without waiting for the app to come to the front', async () => {
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        return `data:image/jpeg;base64,${book.title}`;
      },
    } as unknown as BookLookup);
    asked = [];
    const stop = attachMissingCovers();
    for (let i = 0; i < 5; i++) await flush();
    expect(asked.sort()).toEqual(['Middlemarch', 'Persuasion']);
    expect(Object.keys(library().covers).sort()).toEqual(['b1', 'b2', 'b3']);
    stop();
  });

  test('fetches a pick whose cover is missing, every time', async () => {
    const cover = jest.fn(async () => 'data:image/jpeg;base64,PICK');
    setBookLookup({
      online: async () => true,
      cover,
      coverFor: async () => null,
    } as unknown as BookLookup);
    useAppearance.setState({ internet: 'never' });
    await library().addPicks(['Horror'], 'spread');
    useAppearance.setState({ internet: 'always' });
    expect(library().picksWithoutCover().length).toBeGreaterThan(0);
    await sweepCovers();
    expect(cover).toHaveBeenCalled();
    expect(library().picksWithoutCover()).toEqual([]);
  });

  test('an unreachable Open Library is asked again on its own while the app is open', async () => {
    jest.useFakeTimers();
    let up = false;
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        if (!up) throw new TypeError('Network request failed');
        return `data:image/jpeg;base64,${book.title}`;
      },
    } as unknown as BookLookup);
    asked = [];
    await sweepCovers();
    expect(asked).toHaveLength(2);
    expect(library().covers.b1).toBeUndefined();
    up = true;
    await jest.advanceTimersByTimeAsync(COVER_RETRY_DELAYS_MS[0]);
    expect(asked).toHaveLength(4);
    expect(library().covers.b1).toBe('data:image/jpeg;base64,Middlemarch');
    // Nothing left unreachable: no more tries.
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(asked).toHaveLength(4);
  });

  test('the retries stop while the app is in the background', async () => {
    jest.useFakeTimers();
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        throw new TypeError('Network request failed');
      },
    } as unknown as BookLookup);
    asked = [];
    await sweepCovers();
    expect(asked).toHaveLength(2);
    stopCoverRetries();
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(asked).toHaveLength(2);
  });
});

test('picks are in the one cover run with every other book (2026-12-16)', async () => {
  await library().addPicks(['Horror'], 'spread');
  expect(
    library()
      .booksWithoutCover()
      .some(b => b.pick),
  ).toBe(true);
});

describe('a book never goes back to its binding (2026-12-16)', () => {
  const emma = {
    title: 'Emma',
    author: 'Jane Austen',
    totalPages: 880,
    binding: null,
  };

  test('taking a cover off puts the next one the phone holds on', async () => {
    await db.execute(
      `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
       VALUES ('b3', NULL, NULL, 1, 5, 'data:image/jpeg;base64,KEPT'),
              ('b3', NULL, NULL, 1, 9, 'data:image/jpeg;base64,MINE')`,
    );
    expect(await library().editBook('b3', emma, null)).toEqual({ ok: true });
    expect(library().covers.b3).toBe('data:image/jpeg;base64,KEPT');
  });

  test('with no other on the phone, one is looked up online; with none, it stays', async () => {
    useAppearance.setState({ internet: 'always' });
    setBookLookup({
      online: async () => true,
      editions: async () => [
        { editionKey: '/books/OL1M', coverId: 1, year: null },
      ],
      cover: async () => 'data:image/jpeg;base64,MINE',
      coverFor: async () => 'data:image/jpeg;base64,OTHER',
    } as unknown as BookLookup);
    expect(await library().editBook('b3', emma, null)).toEqual({ ok: true });
    expect(library().covers.b3).toBe('data:image/jpeg;base64,OTHER');
    setBookLookup({
      online: async () => true,
      editions: async () => [],
      coverFor: async () => 'data:image/jpeg;base64,OTHER',
    } as unknown as BookLookup);
    expect(await library().editBook('b3', emma, null)).toEqual({
      ok: true,
      coverKept: true,
    });
    expect(library().covers.b3).toBe('data:image/jpeg;base64,OTHER');
  });

  test('offline or with Never, it stays and says so', async () => {
    useAppearance.setState({ internet: 'never' });
    expect(await library().editBook('b3', emma, null)).toEqual({
      ok: true,
      coverKept: true,
    });
    expect(library().covers.b3).toBe('data:image/jpeg;base64,MINE');
  });

  test('a cover taken off before is looked for again', async () => {
    await db.execute("DELETE FROM book_covers WHERE book_id = 'b3'");
    await db.execute("INSERT INTO covers_removed (book_id) VALUES ('b3')");
    await library().refresh();
    expect(
      library()
        .booksWithoutCover()
        .map(b => b.id),
    ).toContain('b3');
  });
});

describe('a slow Open Library never holds up the rest (2026-12-16)', () => {
  const slow = () => new LookupError('timeout', 'Aborted');

  test('a book too slow is marked unreachable, not "not found", and the next is tried', async () => {
    lookup(async title => {
      if (title === 'Middlemarch') throw slow();
      return `data:image/jpeg;base64,${title}`;
    });
    expect(await library().fetchMissingCovers()).toEqual({
      fetched: 1,
      missing: 0,
    });
    expect(library().coverOutcomes).toEqual({ b1: 'unreachable' });
    expect(library().covers.b2).toBe('data:image/jpeg;base64,Persuasion');
    // Not paused: looked for again, after books not tried yet.
    expect(
      library()
        .booksWithoutCover()
        .map(b => b.id),
    ).toEqual(['b1']);
  });

  test('books Open Library was slow for go after those not tried yet', async () => {
    lookup(async () => {
      throw slow();
    });
    await library().fetchMissingCovers();
    expect(asked).toHaveLength(2);
    await insertBook(db, {
      ...base,
      id: 'b4',
      isbn: null,
      title: 'Lady Susan',
      addedAt: 0,
    });
    await library().refresh();
    expect(
      library()
        .booksWithoutCover()
        .map(b => b.id)[0],
    ).toBe('b4');
  });

  test('three books in a row too slow end the run', async () => {
    for (const [id, title] of [
      ['b4', 'A'],
      ['b5', 'B'],
      ['b6', 'C'],
    ] as const)
      await insertBook(db, { ...base, id, isbn: null, title });
    await library().refresh();
    lookup(async () => {
      throw slow();
    });
    await library().fetchMissingCovers();
    expect(asked).toHaveLength(3);
  });
});

describe('Settings → Covers (2026-12-05)', () => {
  beforeEach(() => {
    useAppearance.setState({ internet: 'ask' });
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        return null;
      },
    } as unknown as BookLookup);
    asked = [];
  });

  test('Find missing covers looks again at books already tried in this launch', async () => {
    await library().fetchMissingCovers();
    expect(asked).toHaveLength(2);
    expect(await library().retryMissingCovers()).toEqual({
      kind: 'done',
      fetched: 0,
      missing: 2,
      left: 2,
    });
    expect(asked).toHaveLength(4);
    // Each says why it is still a binding.
    expect(library().coverOutcomes).toEqual({ b1: 'notFound', b2: 'notFound' });
  });

  test('an unreachable Open Library marks each book it was asking about', async () => {
    setBookLookup({
      online: async () => true,
      coverFor: async () => {
        throw new Error('unreachable');
      },
    } as unknown as BookLookup);
    expect(await library().retryMissingCovers()).toEqual({
      kind: 'done',
      fetched: 0,
      missing: 0,
      left: 2,
    });
    expect(Object.values(library().coverOutcomes)).toEqual([
      'unreachable',
      'unreachable',
    ]);
  });

  test('picks count, get their own cover, and fall back to the lookup when it fails', async () => {
    const cover = jest.fn(async () => null);
    setBookLookup({
      online: async () => true,
      cover,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        return `data:image/jpeg;base64,${book.title}`;
      },
    } as unknown as BookLookup);
    const { added } = await library().addPicks(['Horror'], 'spread');
    expect(added).toBeGreaterThan(0);
    const result = await library().retryMissingCovers();
    expect(cover).toHaveBeenCalled();
    expect(result).toMatchObject({ kind: 'done', left: 0 });
    // Their own covers didn't come, so the lookup found them, as for any book.
    const picks = library().books.filter(b => b.pick);
    expect(picks.every(b => library().covers[b.id])).toBe(true);
    expect(asked).toEqual(expect.arrayContaining([picks[0].title]));
  });

  test('sends nothing with Never, or offline', async () => {
    useAppearance.setState({ internet: 'never' });
    expect(await library().retryMissingCovers()).toEqual({ kind: 'never' });
    useAppearance.setState({ internet: 'always' });
    setBookLookup({
      online: async () => false,
      coverFor: async () => {
        asked.push('x');
        return null;
      },
    } as unknown as BookLookup);
    expect(await library().retryMissingCovers()).toEqual({ kind: 'offline' });
    expect(asked).toEqual([]);
  });

  test('never replaces a cover the book has', async () => {
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        return 'data:image/jpeg;base64,FOUND';
      },
    } as unknown as BookLookup);
    await library().retryMissingCovers();
    expect(asked).not.toContain('Emma');
    expect(library().covers.b3).toBe('data:image/jpeg;base64,MINE');
  });

  test('a book that found nothing is looked for again after a day (2026-12-16)', async () => {
    await library().fetchMissingCovers();
    expect(library().booksWithoutCover()).toEqual([]);
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now');
    clock.mockReturnValue(now + NOT_FOUND_PAUSE_MS - 1000);
    expect(library().booksWithoutCover()).toEqual([]);
    clock.mockReturnValue(now + NOT_FOUND_PAUSE_MS + 1000);
    expect(library().booksWithoutCover()).toHaveLength(2);
    clock.mockRestore();
  });
});

describe('coming back online, with Always Allow', () => {
  const NetInfo = jest.requireMock('@react-native-community/netinfo');
  let listener: (state: { isConnected: boolean; type: string }) => void;

  beforeEach(() => {
    (NetInfo.addEventListener as jest.Mock).mockImplementation(fn => {
      listener = fn;
      return () => {};
    });
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        return null;
      },
    } as unknown as BookLookup);
    asked = [];
  });

  const flush = () => new Promise<void>(r => setImmediate(r));

  test('looks again for books Open Library could not be reached for; not-found ones wait (2026-12-16)', async () => {
    useAppearance.setState({ internet: 'always' });
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        if (book.title === 'Persuasion')
          throw new TypeError('Network request failed');
        return null;
      },
    } as unknown as BookLookup);
    const stop = attachMissingCovers();
    for (let i = 0; i < 5; i++) await flush();
    expect(asked.sort()).toEqual(['Middlemarch', 'Persuasion']);
    listener({ isConnected: false, type: 'none' });
    listener({ isConnected: true, type: 'wifi' });
    for (let i = 0; i < 5; i++) await flush();
    expect(asked.sort()).toEqual(['Middlemarch', 'Persuasion', 'Persuasion']);
    stop();
  });

  test('with Ask Each Time, looks again on its own too (2026-12-05)', async () => {
    useAppearance.setState({ internet: 'ask' });
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        throw new TypeError('Network request failed');
      },
    } as unknown as BookLookup);
    const stop = attachMissingCovers();
    for (let i = 0; i < 5; i++) await flush();
    // At launch, then again on coming back online.
    expect(asked).toHaveLength(2);
    listener({ isConnected: false, type: 'none' });
    listener({ isConnected: true, type: 'wifi' });
    for (let i = 0; i < 5; i++) await flush();
    expect(asked).toHaveLength(4);
    stop();
  });

  test('sends nothing with Never', async () => {
    useAppearance.setState({ internet: 'never' });
    const stop = attachMissingCovers();
    listener({ isConnected: false, type: 'none' });
    listener({ isConnected: true, type: 'wifi' });
    await flush();
    expect(asked).toEqual([]);
    stop();
  });
});

describe('while the phone is being set up', () => {
  const idle = useIdentity.getState();
  const flush = () => new Promise<void>(r => setImmediate(r));
  const online = (answer: () => Promise<string | null>) => {
    asked = [];
    setBookLookup({
      online: async () => true,
      coverFor: async (book: { title: string }) => {
        asked.push(book.title);
        return answer();
      },
    } as unknown as BookLookup);
  };
  afterEach(() => {
    useIdentity.setState(idle, true);
    useOnboardingDraft.getState().reset();
  });

  test('nothing is looked up before the Internet page is answered', async () => {
    online(async () => null);
    useIdentity.setState({ phase: 'onboarding' });
    await library().refresh();
    await sweepCovers();
    expect(asked).toEqual([]);
    useOnboardingDraft.getState().answerInternet();
    await sweepCovers();
    expect(asked.length).toBeGreaterThan(0);
  });

  test('a launch waits until it knows whether the phone is set up', async () => {
    online(async () => null);
    useIdentity.setState({ phase: 'loading' });
    await library().refresh();
    const stop = attachMissingCovers();
    for (let i = 0; i < 5; i++) await flush();
    expect(asked).toEqual([]);
    useIdentity.setState({ phase: 'ready' });
    for (let i = 0; i < 5; i++) await flush();
    expect(asked.length).toBeGreaterThan(0);
    stop();
  });
});
