// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  csvField,
  exportFileName,
  exportedBloomKey,
  looksLikeAppExport,
  planRestore,
  readAppExport,
  restoreIsEmpty,
  shelfName,
  toAppExport,
  toExportText,
  toGoodreadsCsv,
  toStoryGraphCsv,
  withoutPicks,
} from '../../src/domain/exportData';
import type {
  AppExport,
  ExportInput,
  PhoneState,
} from '../../src/domain/exportData';
import { readImport, parseCsv } from '../../src/domain/importCsv';
import type { LibraryBook } from '../../src/domain/library';
import type { Loan } from '../../src/domain/loans';
import { localDate, localTime } from '../../src/domain/week';

const TZ = 'Asia/Kolkata';
const NOW = Date.UTC(2026, 10, 28, 6);
const at = (iso: string) => localTime(iso, 12 * 60, TZ);
const day = (ms: number | null) => (ms === null ? null : localDate(ms, TZ));

function book(
  over: Partial<LibraryBook> & { id: string; title: string },
): LibraryBook {
  return {
    isbn: null,
    author: 'Some Author',
    totalPages: 300,
    binding: null,
    status: 'want',
    addedAt: at('2025-01-01'),
    finishedAt: null,
    pageFloor: 0,
    startedAt: null,
    rating: null,
    review: null,
    stoppedPage: null,
    dnfReason: null,
    importKey: null,
    owned: false,
    ...over,
  };
}

const DUNE = book({
  id: 'b1',
  title: 'Dune, the novel',
  author: 'Frank Herbert',
  isbn: '9780441172719',
  totalPages: 604,
  status: 'finished',
  addedAt: at('2024-01-02'),
  startedAt: at('2024-03-01'),
  finishedAt: at('2024-03-15'),
  rating: 5,
  review: 'Loved it.\nSaid "again", twice.',
  owned: true,
  olWork: 'OL893415W',
  joined: [{ isbn: '9780340960196', pages: 604, joinedAt: 7 }],
  pageSet: 12,
  pageSetAt: 3,
});
const HOBBIT = book({
  id: 'b2',
  title: 'The Hobbit',
  author: 'J.R.R. Tolkien',
});
const STOPPED = book({
  id: 'b3',
  title: 'Middlemarch',
  author: 'George Eliot',
  status: 'dnf',
  finishedAt: at('2023-08-01'),
  dnfReason: 'Slow',
});
const NOW_READING = book({
  id: 'b4',
  title: 'Piranesi',
  author: 'Susanna Clarke',
  status: 'reading',
  startedAt: at('2026-11-01'),
  rating: 4.5,
});

function input(over: Partial<ExportInput> = {}): ExportInput {
  return {
    books: [DUNE, HOBBIT, STOPPED, NOW_READING],
    reads: [
      {
        bookId: 'b1',
        startedAt: at('2020-01-01'),
        finishedAt: at('2020-01-20'),
        stoppedPage: null,
        rating: 4,
        review: null,
        reason: null,
      },
      {
        bookId: 'b4',
        startedAt: null,
        finishedAt: at('2019-05-05'),
        stoppedPage: null,
        rating: null,
        review: null,
        reason: null,
      },
    ],
    sessions: [
      {
        id: 's1',
        bookId: 'b4',
        startPage: 0,
        endPage: 40,
        minutes: 30,
        endedAt: at('2026-11-02'),
        source: 'timer',
        notes: {
          chapter: 'One',
          feeling: null,
          note: 'Odd house',
          quote: 'The Beauty of the House is immeasurable',
          quotePage: 5,
        },
      },
    ],
    lists: [{ id: 'l1', name: 'Sci-Fi Faves', createdAt: 1, position: 0 }],
    listPlaces: [{ listId: 'l1', bookId: 'b1', addedAt: 2 }],
    quotes: [
      { id: 'q1', bookId: 'b1', text: 'Scanned', page: 9, createdAt: 7 },
    ],
    words: [
      {
        id: 'w1',
        bookId: 'b4',
        word: 'vestibule',
        meaning: 'a hall',
        page: 3,
        createdAt: 5,
      },
    ],
    covers: { b1: 'data:image/jpeg;base64,AAAA' },
    copies: [
      {
        bookId: 'b1',
        front: 'data:image/jpeg;base64,FFFF',
        frontSource: 'photo',
        spine: 'data:image/jpeg;base64,SSSS',
        back: null,
        cameFrom: 'A gift',
        condition: 'read',
        updatedAt: 6,
      },
    ],
    pages: [
      {
        id: 'p1',
        bookId: 'b1',
        page: 9,
        kind: 'printed',
        text: 'I must not fear.',
        marks: [{ start: 2, end: 15, colour: 'yellow' }],
        stuck: [
          {
            id: 'n1',
            item: { kind: 'tab', colour: 'normal-Blue' },
            side: 'right',
            at: 0.5,
          },
        ],
        drawing: [],
        photo: null,
        createdAt: 7,
        updatedAt: 8,
      },
    ],
    picks: [{ bookId: 'b1', kind: 'quote', ref: 'q1', createdAt: 9 }],
    details: {},
    editions: {},
    unlocks: [],
    bloom: [
      {
        key: 'welcome',
        amount: 50,
        kind: 'welcome',
        ref: null,
        day: '2025-01-01',
        createdAt: 1,
      },
      {
        key: 'nearby:off1secretaddress',
        amount: 5,
        kind: 'nearby',
        ref: 'off1secretaddress',
        day: '2025-01-02',
        createdAt: 2,
      },
      {
        key: 'circle_join:room-123',
        amount: 10,
        kind: 'circleJoin',
        ref: 'room-123',
        day: '2025-01-03',
        createdAt: 3,
      },
    ],
    readingGoal: 24,
    readingGoals: { authors: 7, days: 5, minutes: 30 },
    loans: [],
    profiles: [],
    ...over,
  };
}

describe('CSV fields', () => {
  it('quotes commas, quotes and line breaks only', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a, b')).toBe('"a, b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line\nbreak')).toBe('"line\nbreak"');
    expect(csvField(null)).toBe('');
    expect(csvField(4.5)).toBe('4.5');
  });

  it('makes Goodreads shelf names', () => {
    expect(shelfName('Sci-Fi Faves')).toBe('sci-fi-faves');
    expect(shelfName('  Book club, 2025! ')).toBe('book-club-2025');
  });
});

describe('Goodreads export', () => {
  const csv = toGoodreadsCsv(input(), TZ);

  it('reads back through the Goodreads import', () => {
    const read = readImport(csv, TZ, NOW);
    if (!read.ok) throw new Error(read.error);
    expect(read.source).toBe('goodreads');
    const [dune, hobbit, stopped, reading] = read.books;
    expect(dune).toMatchObject({
      title: 'Dune, the novel',
      author: 'Frank Herbert',
      totalPages: 604,
      status: 'finished',
      rating: 5,
      review: 'Loved it.\nSaid "again", twice.',
      isbn: '9780441172719',
    });
    expect(day(dune.finishedAt)).toBe('2024-03-15');
    expect(day(dune.addedAt)).toBe('2024-01-02');
    expect(hobbit.status).toBe('want');
    expect(stopped.status).toBe('dnf');
    expect(day(stopped.finishedAt)).toBe('2023-08-01');
    expect(reading.status).toBe('reading');
    // Goodreads keeps whole stars.
    expect(reading.rating).toBe(5);
    // A book being read again keeps its last read as an earlier one.
    expect(reading.earlierReads.map(r => day(r.finishedAt))).toEqual([
      '2019-05-05',
    ]);
  });

  it('writes lists as shelves, the read count and owned copies', () => {
    const [header, dune] = parseCsv(csv);
    const row = Object.fromEntries(header.map((h, i) => [h, dune[i]]));
    expect(row.Bookshelves).toBe('sci-fi-faves');
    expect(row['Read Count']).toBe('2');
    expect(row['Owned Copies']).toBe('1');
    expect(row['Author l-f']).toBe('Herbert, Frank');
    expect(row.ISBN13).toBe('="9780441172719"');
  });
});

describe('StoryGraph export', () => {
  const csv = toStoryGraphCsv(input(), TZ);

  it('reads back through the StoryGraph import with every read', () => {
    const read = readImport(csv, TZ, NOW);
    if (!read.ok) throw new Error(read.error);
    expect(read.source).toBe('storygraph');
    const [dune, hobbit, stopped, reading] = read.books;
    expect(dune).toMatchObject({
      title: 'Dune, the novel',
      status: 'finished',
      rating: 5,
      review: 'Loved it.\nSaid "again", twice.',
    });
    expect(day(dune.startedAt)).toBe('2024-03-01');
    expect(day(dune.finishedAt)).toBe('2024-03-15');
    expect(
      dune.earlierReads.map(r => [day(r.startedAt), day(r.finishedAt)]),
    ).toEqual([['2020-01-01', '2020-01-20']]);
    expect(hobbit.status).toBe('want');
    expect(stopped.status).toBe('dnf');
    expect(reading.rating).toBe(4.5);
    expect(reading.earlierReads).toHaveLength(1);
  });

  it('writes lists as tags', () => {
    const [header, dune] = parseCsv(csv);
    const row = Object.fromEntries(header.map((h, i) => [h, dune[i]]));
    expect(row.Tags).toBe('Sci-Fi Faves');
    expect(row['Owned?']).toBe('Yes');
  });
});

describe('Stoddle export', () => {
  const data = toAppExport(input(), NOW, '0.16.0');
  const text = JSON.stringify(data);

  it('names its files', () => {
    expect(exportFileName('stoddle', NOW, TZ)).toBe(
      'Stoddle export 2026-11-28.json',
    );
    expect(exportFileName('goodreads', NOW, TZ)).toBe(
      'Stoddle for Goodreads 2026-11-28.csv',
    );
  });

  it('holds no address or circle id', () => {
    expect(text).not.toContain('off1');
    expect(text).not.toContain('room-123');
    expect(data.library.bloom.map(r => r.ref)).toEqual([null, null, null]);
    expect(exportedBloomKey('nearby:off1secretaddress')).toMatch(
      /^nearby:h~[0-9a-f]{16}$/,
    );
    // Hashing is stable, and a hashed key stays as it is.
    const hashed = exportedBloomKey('nearby:off1secretaddress');
    expect(exportedBloomKey(hashed)).toBe(hashed);
  });

  it('reads back whole', () => {
    expect(looksLikeAppExport(text)).toBe(true);
    expect(looksLikeAppExport('Title,Author\n')).toBe(false);
    const read = readAppExport(text);
    if (!read.ok) throw new Error(read.error);
    expect(read.data.library.books).toEqual(data.library.books);
    expect(read.data.library.books[0]!.olWork).toBe('OL893415W');
    // Anything but an Open Library ID is dropped.
    const bad = readAppExport(
      text.replace('OL893415W', 'https://evil.example/x'),
    );
    expect(bad.ok && bad.data.library.books[0]!.olWork).toBeUndefined();
    expect(read.data.library.sessions).toEqual(data.library.sessions);
    expect(read.data.library.words).toEqual(data.library.words);
    expect(read.data.library.quotes).toEqual(data.library.quotes);
    expect(read.data.library.copies).toEqual(data.library.copies);
    expect(read.data.library.pages).toEqual(data.library.pages);
    expect(read.data.library.readingGoal).toBe(24);
  });

  it('still restores an export made before the app was renamed', () => {
    const old = JSON.stringify({ ...data, format: 'reading-circle-export' });
    const read = readAppExport(old);
    if (!read.ok) throw new Error(read.error);
    expect(read.data.format).toBe('stoddle-export');
    expect(read.data.library.books).toEqual(data.library.books);
    expect(read.data.library.sessions).toEqual(data.library.sessions);
  });

  it('reads a file from before your copy, which has none', () => {
    const library = { ...data.library, copies: undefined, pages: undefined };
    const read = readAppExport(JSON.stringify({ ...data, library }));
    if (!read.ok) throw new Error(read.error);
    expect(read.data.library.copies).toEqual([]);
    expect(read.data.library.pages).toEqual([]);
  });

  it('turns away a copy whose picture is a web address', () => {
    const copies = [
      { ...data.library.copies[0], spine: 'https://x.example/s' },
    ];
    expect(
      readAppExport(
        JSON.stringify({ ...data, library: { ...data.library, copies } }),
      ),
    ).toEqual({ ok: false, error: 'DAMAGED' });
  });

  it('turns away other files', () => {
    expect(readAppExport('not json')).toEqual({
      ok: false,
      error: 'NOT_STODDLE',
    });
    expect(readAppExport('{"format":"other"}')).toEqual({
      ok: false,
      error: 'NOT_STODDLE',
    });
    expect(readAppExport(JSON.stringify({ ...data, version: 99 }))).toEqual({
      ok: false,
      error: 'NEWER_VERSION',
    });
    expect(
      readAppExport(
        JSON.stringify({
          ...data,
          library: { ...data.library, books: [{ id: 1 }] },
        }),
      ),
    ).toEqual({ ok: false, error: 'DAMAGED' });
    expect(
      readAppExport(
        JSON.stringify({
          ...data,
          library: {
            ...data.library,
            covers: { b1: 'https://example.com/x.jpg' },
          },
        }),
      ),
    ).toEqual({ ok: false, error: 'DAMAGED' });
  });
});

const EMPTY_PHONE: PhoneState = {
  books: [],
  reads: [],
  sessions: [],
  lists: [],
  listPlaces: [],
  words: [],
  quotes: [],
  covers: {},
  copies: [],
  pages: [],
  picks: [],
  details: {},
  editions: {},
  unlocks: [],
  bloomKeys: [],
  readingGoal: null,
  readingGoals: { authors: null, days: null, minutes: null },
  loans: [],
  profiles: [],
};

const phoneProfile = (
  id: string,
  over: Partial<PhoneState['profiles'][number]> = {},
): PhoneState['profiles'][number] => ({
  id,
  label: id,
  name: 'Reader',
  handle: id,
  colour: 'oxblood',
  inUse: false,
  ...over,
});

function exported(over: Partial<ExportInput> = {}): AppExport {
  const read = readAppExport(
    JSON.stringify(toAppExport(input(over), NOW, '0.16.0')),
  );
  if (!read.ok) throw new Error(read.error);
  return read.data;
}

describe('restoring', () => {
  it('brings everything onto an empty phone', () => {
    const plan = planRestore(EMPTY_PHONE, exported());
    expect(plan.newBooks.map(b => b.id)).toEqual(['b1', 'b2', 'b3', 'b4']);
    expect(plan.sessions).toHaveLength(1);
    expect(plan.sessions[0].notes.quote).toBe(
      'The Beauty of the House is immeasurable',
    );
    expect(plan.reads).toHaveLength(2);
    expect(plan.words).toHaveLength(1);
    expect(plan.newLists).toHaveLength(1);
    expect(plan.listPlaces).toHaveLength(1);
    expect(plan.covers).toEqual({ b1: 'data:image/jpeg;base64,AAAA' });
    expect(plan.copies.map(c => [c.bookId, c.cameFrom])).toEqual([
      ['b1', 'A gift'],
    ]);
    expect(plan.bloom).toHaveLength(3);
    expect(plan.readingGoal).toBe(24);
    expect(plan.counts).toMatchObject({ newBooks: 4, alreadyHere: 0 });
  });

  it('adds nothing twice when the same file is restored again', () => {
    const data = exported();
    const plan = planRestore(EMPTY_PHONE, data);
    const after: PhoneState = {
      books: plan.newBooks,
      reads: plan.reads,
      sessions: plan.sessions,
      lists: plan.newLists,
      listPlaces: plan.listPlaces,
      words: plan.words,
      quotes: plan.quotes,
      covers: plan.covers,
      copies: plan.copies,
      pages: plan.pages,
      picks: plan.picks,
      details: plan.details,
      editions: plan.editions,
      unlocks: plan.unlocks,
      loans: plan.loans,
      bloomKeys: plan.bloom.map(r => r.key),
      readingGoal: plan.readingGoal,
      readingGoals: plan.readingGoals,
      profiles: [],
    };
    expect(restoreIsEmpty(planRestore(after, data))).toBe(true);
  });

  it('a photographed book paid for in the file is paid for under the phone’s id', () => {
    const file = exported({
      bloom: [
        {
          key: 'photos:b1',
          amount: 20,
          kind: 'photos',
          ref: 'b1',
          day: '2027-01-02',
          createdAt: 3,
        },
      ],
    });
    const [mine] = planRestore(EMPTY_PHONE, file).newBooks;
    const plan = planRestore(
      { ...EMPTY_PHONE, books: [{ ...mine!, id: 'here' }] },
      file,
    );
    expect(plan.bloom.map(r => [r.key, r.ref])).toEqual([
      ['photos:here', 'here'],
    ]);
  });

  it('matches hashed Bloom keys against the phone’s own', () => {
    const plan = planRestore(
      { ...EMPTY_PHONE, bloomKeys: ['welcome', 'nearby:off1secretaddress'] },
      exported(),
    );
    expect(plan.bloom.map(r => r.kind)).toEqual(['circleJoin']);
  });

  it('keeps a friend’s copy apart from the reader’s own of the same book', () => {
    const [mine] = planRestore(EMPTY_PHONE, exported()).newBooks;
    const lent = { ...mine!, id: 'lent', borrowed: true, lentCover: true };
    const file = toAppExport(input(), NOW, '1.2.0');
    file.library.books.push(lent);
    const read = readAppExport(JSON.stringify(file));
    if (!read.ok) throw new Error(read.error);
    const plan = planRestore({ ...EMPTY_PHONE, books: [mine!] }, read.data);
    expect(plan.newBooks.find(b => b.id === 'lent')).toMatchObject({
      borrowed: true,
      lentCover: true,
    });
  });

  it('merges into a book already here, by title and author, under the phone’s id', () => {
    const mine = book({
      id: 'phone-piranesi',
      title: 'Piranesi',
      author: 'Susanna Clarke',
      status: 'reading',
      totalPages: 20,
      rating: 3,
    });
    const plan = planRestore(
      {
        ...EMPTY_PHONE,
        books: [mine],
        lists: [{ id: 'l1', name: 'Sci-Fi Faves', createdAt: 1, position: 0 }],
      },
      exported(),
    );
    expect(plan.newBooks.map(b => b.id)).toEqual(['b1', 'b2', 'b3']);
    expect(plan.counts.alreadyHere).toBe(1);
    // Its sessions, words and earlier reads come in under the phone's id…
    expect(plan.sessions.map(s => s.bookId)).toEqual(['phone-piranesi']);
    expect(plan.words.map(w => w.bookId)).toEqual(['phone-piranesi']);
    expect(plan.reads.filter(r => r.bookId === 'phone-piranesi')).toHaveLength(
      1,
    );
    // …its own rating stays, and its page count grows to fit the sessions.
    expect(plan.filledBooks).toEqual([{ ...mine, totalPages: 40 }]);
    // The list is already here.
    expect(plan.newLists).toEqual([]);
  });

  it('fills only what a book here lacks', () => {
    const mine = book({
      id: 'phone-dune',
      title: 'Dune, the novel',
      author: 'Frank Herbert',
      isbn: '9780441172719',
      status: 'reading',
    });
    const plan = planRestore({ ...EMPTY_PHONE, books: [mine] }, exported());
    const filled = plan.filledBooks.find(b => b.id === 'phone-dune');
    expect(filled).toMatchObject({
      status: 'reading',
      rating: 5,
      review: 'Loved it.\nSaid "again", twice.',
      owned: true,
      olWork: 'OL893415W',
      joined: [{ isbn: '9780340960196', pages: 604, joinedAt: 7 }],
    });
    expect(plan.covers['phone-dune']).toBe('data:image/jpeg;base64,AAAA');
    expect(plan.listPlaces).toEqual([
      { listId: 'l1', bookId: 'phone-dune', addedAt: 2 },
    ]);
  });

  it('fills only the goals the phone has none for', () => {
    const plan = planRestore(
      {
        ...EMPTY_PHONE,
        readingGoals: { authors: 3, days: null, minutes: null },
      },
      exported(),
    );
    expect(plan.readingGoals).toEqual({ authors: 3, days: 5, minutes: 30 });
    expect(plan.newGoals).toBe(true);
  });

  it('reads a file from before the other goals, or with odd ones', () => {
    const file = JSON.parse(JSON.stringify(exported()));
    delete file.library.readingGoals;
    const old = readAppExport(JSON.stringify(file));
    if (!old.ok) throw new Error(old.error);
    expect(old.data.library.readingGoals).toEqual({
      authors: null,
      days: null,
      minutes: null,
    });
    expect(planRestore(EMPTY_PHONE, old.data).newGoals).toBe(false);
    file.library.readingGoals = { authors: 'x', days: 9, minutes: 20 };
    const odd = readAppExport(JSON.stringify(file));
    if (!odd.ok) throw new Error(odd.error);
    expect(odd.data.library.readingGoals).toEqual({
      authors: null,
      days: null,
      minutes: 20,
    });
  });

  it('keeps the phone’s cover and reading goal', () => {
    const mine = book({
      id: 'b1',
      title: 'Dune, the novel',
      author: 'Frank Herbert',
    });
    const plan = planRestore(
      {
        ...EMPTY_PHONE,
        books: [mine],
        covers: { b1: 'data:image/png;base64,MINE' },
        readingGoal: 10,
      },
      exported(),
    );
    expect(plan.covers.b1).toBeUndefined();
    expect(plan.readingGoal).toBeNull();
  });

  it('adds profiles up to five, with free handles', () => {
    const profile = (id: string, handle: string) => ({
      id,
      label: id,
      name: 'Reader',
      handle,
      about: '',
      picture: 'initials' as const,
      symbol: null,
      colour: 'oxblood' as const,
      genres: [],
      formats: [],
      pace: null,
      languages: [],
      interests: [],
      favourites: [],
      shares: {} as never,
      createdAt: 1,
    });
    const data = exported({
      profiles: [
        profile('p1', 'reader'),
        profile('p2', 'other'),
        profile('p3', 'third'),
      ],
    });
    const phone = {
      ...EMPTY_PHONE,
      profiles: [
        phoneProfile('p1', { handle: 'reader' }),
        phoneProfile('x1', { handle: 'other', colour: 'ochre' }),
        phoneProfile('x2', { handle: 'a', colour: 'moss' }),
        phoneProfile('x3', { handle: 'b', colour: 'plum' }),
      ],
    };
    const plan = planRestore(phone, data);
    expect(plan.profiles.map(p => [p.id, p.handle])).toEqual([
      ['p2', 'other_2'],
    ]);
    expect(plan.counts.profilesSkipped).toBe(1);
  });
});

test('a file from before 1.1 with a profile photo restores without it (1.1)', () => {
  const file = JSON.parse(JSON.stringify(toAppExport(input({}), NOW, '1.0.0')));
  const old = (id: string, symbol: string | null) => ({
    id,
    label: id,
    name: 'Reader',
    handle: id,
    picture: 'photo',
    symbol,
    colour: 'oxblood',
    createdAt: 1,
    photo: 'data:image/jpeg;base64,AAAA',
  });
  file.profiles = [old('p1', 'moon'), old('p2', null)];
  const read = readAppExport(JSON.stringify(file));
  if (!read.ok) throw new Error(read.error);
  expect(read.data.profiles.map(p => p.picture)).toEqual([
    'symbol',
    'initials',
  ]);
  expect(JSON.stringify(read.data.profiles)).not.toContain('AAAA');
});

describe('which profile is main after a restore', () => {
  const old = (id: string, over: object = {}) => ({
    id,
    label: 'Personal',
    name: 'Reader',
    handle: 'reader',
    about: '',
    picture: 'initials' as const,
    symbol: null,
    colour: 'oxblood' as const,
    genres: [],
    formats: [],
    pace: null,
    languages: [],
    interests: [],
    favourites: [],
    shares: {} as never,
    createdAt: 1,
    ...over,
  });
  /** The profile setup made after a reset: the same words as the old one, nothing using it. */
  const setup = (over: Partial<PhoneState['profiles'][number]> = {}) =>
    phoneProfile('new', { label: 'Personal', handle: 'reader', ...over });
  const plan = (
    phone: PhoneState['profiles'],
    mainId?: string,
    file = [old('old')],
  ) =>
    planRestore(
      { ...EMPTY_PHONE, profiles: phone },
      exported({ profiles: file }),
      mainId,
    );

  it('after a reset, picks the restored one, which stays as it was', () => {
    const p = plan([setup()]);
    expect(p.mainId).toBe('old');
    expect(p.profiles[0]).toMatchObject({
      label: 'Personal',
      handle: 'reader',
      colour: 'oxblood',
    });
    expect(p.patchedProfiles).toHaveLength(1);
    expect(p.patchedProfiles[0]).toMatchObject({
      id: 'new',
      label: 'Personal 2',
      handle: 'reader_2',
    });
    expect(p.patchedProfiles[0].colour).not.toBe('oxblood');
    expect(p.mainChoices).toEqual([
      { id: 'new', label: 'Personal', name: 'Reader', restored: false },
      { id: 'old', label: 'Personal', name: 'Reader', restored: true },
    ]);
  });

  it('keeps the phone’s when chosen, and numbers the restored one', () => {
    const p = plan([setup()], 'new');
    expect(p.mainId).toBe('new');
    expect(p.patchedProfiles).toEqual([]);
    expect(p.profiles[0]).toMatchObject({
      label: 'Personal 2',
      handle: 'reader_2',
    });
    expect(p.profiles[0].colour).not.toBe('oxblood');
  });

  it('never changes the handle or colour of a profile others see', () => {
    const seen = [setup({ inUse: true })];
    expect(plan(seen).mainId).toBe('new');
    const p = plan(seen, 'old');
    // Only its private name moves.
    expect(p.patchedProfiles).toEqual([
      { id: 'new', label: 'Personal 2', handle: 'reader', colour: 'oxblood' },
    ]);
    expect(p.profiles[0]).toMatchObject({
      label: 'Personal',
      handle: 'reader_2',
    });
    expect(p.profiles[0].colour).not.toBe('oxblood');
  });

  it('keeps the current main on a phone with more than one profile', () => {
    const p = plan([setup(), phoneProfile('w', { colour: 'moss' })]);
    expect(p.mainId).toBe('new');
  });

  it('offers no choice when no profile is added', () => {
    const there = plan([setup(), phoneProfile('old', { colour: 'moss' })]);
    expect(there.mainChoices).toEqual([]);
    expect(there.patchedProfiles).toEqual([]);
    expect(there.mainId).toBe('new');
    const full = plan(
      ['a', 'b', 'c', 'd', 'e'].map(id => phoneProfile(id)),
      'old',
    );
    expect(full.mainChoices).toEqual([]);
    expect(full.mainId).toBe('a');
  });
});

describe('loans in an export (lending)', () => {
  const lent: Loan = {
    id: 'L1',
    bookId: 'b1',
    role: 'lender',
    peer: { address: 'off1anaxyz', name: 'Ana', emoji: 'fox', colour: 'teal' },
    profileId: 'p1',
    edition: {
      isbn: '9780441013593',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 604,
      published: null,
      publisher: null,
      coverId: 5,
    },
    state: 'active',
    returnBy: null,
    progress: { page: 40, totalPages: 604, status: 'reading', lastReadAt: 3 },
    progressAt: 4,
    extras: { rating: 4 },
    coverFileId: 'file-1',
    // Between the two phones only: never in an export.
    coming: { files: 2, bytes: 5000 },
    restored: false,
    createdAt: 1,
    closedAt: null,
  };

  it('never writes the friend’s address', () => {
    const text = toExportText(
      'stoddle',
      input({ loans: [lent] }),
      NOW,
      TZ,
      '1.0.0',
    );
    expect(text).not.toContain('off1');
    expect(text).toContain('"name":"Ana"');
  });

  it('restores loans as history that never syncs, once', () => {
    const plan = planRestore(EMPTY_PHONE, exported({ loans: [lent] }));
    expect(plan.loans).toEqual([
      {
        ...lent,
        peer: { ...lent.peer, address: null },
        coverFileId: null,
        coming: undefined,
        restored: true,
      },
    ]);
    expect(restoreIsEmpty(plan)).toBe(false);
    const again = planRestore(
      { ...EMPTY_PHONE, loans: [{ id: 'L1' }] },
      exported({ loans: [lent] }),
    );
    expect(again.loans).toEqual([]);
  });

  it('reads an older export without loans', () => {
    const plan = planRestore(EMPTY_PHONE, exported());
    expect(plan.loans).toEqual([]);
  });
});

describe('Stoddle picks in an export', () => {
  it('leaves untouched picks out, with their covers and details', () => {
    const pick = book({ id: 'pick', title: 'The Hobbit', pick: true });
    const all = input({
      books: [DUNE, pick],
      covers: { b1: 'data:a', pick: 'data:b' },
      details: {
        pick: {
          publisher: null,
          published: null,
          subjects: [],
          description: null,
          fetchedAt: 1,
        },
      },
      editions: { pick: [] },
    });
    const kept = withoutPicks(all);
    expect(kept.books).toEqual([DUNE]);
    expect(kept.covers).toEqual({ b1: 'data:a' });
    expect(kept.details).toEqual({});
    expect(kept.editions).toEqual({});
    expect(kept.sessions).toBe(all.sessions);
  });
});
