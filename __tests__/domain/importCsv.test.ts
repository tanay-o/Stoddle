// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  importKeyOf,
  parseCsv,
  pileCounts,
  planImport,
  readImport,
} from '../../src/domain/importCsv';
import type { ImportedBook } from '../../src/domain/importCsv';
import type { LibraryBook } from '../../src/domain/library';
import { localDate } from '../../src/domain/week';

const TZ = 'Asia/Kolkata';
const NOW = Date.UTC(2026, 10, 18, 6);
const day = (at: number | null) => (at === null ? null : localDate(at, TZ));

const GOODREADS = [
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies',
  '1,"Dune (Dune, #1)",Frank Herbert,"Herbert, Frank",,"=""0441172717""","=""9780441172719""",5,4.27,Ace,Paperback,604,1990,1965,2024/03/15,2024/01/02,,,read,"Loved it.<br/><br/>Again!",,,1,0',
  '2,The Hobbit,J.R.R. Tolkien,"Tolkien, J.R.R.",,"=""""","=""""",0,4.29,,,,,,,2025/05/06,to-read,to-read (#1),to-read,,,,0,0',
  '3,Middlemarch,George Eliot,"Eliot, George",,,,0,3.98,,,880,,,,2023/07/08,abandoned,abandoned,abandoned,,,,0,0',
  '4,Currently,Someone,,,,,0,4,,,300,,,,2026/11/01,,,currently-reading,,,,0,0',
].join('\r\n');

const STORYGRAPH = [
  'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?',
  'Piranesi,Susanna Clarke,,9781635575637,paperback,read,2025/01/01,2025/03/10,"2024/02/01-2024/02/20, 2025/03/01-2025/03/10",2,mysterious,medium,Plot,,,,,4.25,"A house of ""rooms"".",,,,No',
  'Stopped Book,"A. Writer, B. Writer",,B0ABCDEF12,ebook,did-not-finish,2025/02/02,2025/02/10,2025/02/10,1,,,,,,,,,,,,,No',
  'Not Yet,Some One,,,,to-read,2026/01/05,,,0,,,,,,,,,,,,,No',
  ',Nobody,,,,to-read,2026/01/05,,,0,,,,,,,,,,,,,No',
].join('\n');

describe('reading CSV', () => {
  it('follows RFC 4180: quotes, doubled quotes, commas and line breaks inside quotes', () => {
    expect(
      parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line\nbreak"\n\n1,,3'),
    ).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line\nbreak'],
      ['1', '', '3'],
    ]);
  });

  it('refuses a file that is empty or from somewhere else', () => {
    expect(readImport('', TZ, NOW)).toEqual({ ok: false, error: 'EMPTY' });
    expect(readImport('Name,Email\nA,b', TZ, NOW)).toEqual({
      ok: false,
      error: 'UNKNOWN_SOURCE',
    });
  });
});

describe('Goodreads', () => {
  const result = readImport(GOODREADS, TZ, NOW);
  if (!result.ok) throw new Error('read');
  const [dune, hobbit, middlemarch, current] = result.books;

  it('maps each shelf to a pile, with dates, rating and review', () => {
    expect(result.source).toBe('goodreads');
    expect(dune).toMatchObject({
      title: 'Dune (Dune, #1)',
      author: 'Frank Herbert',
      totalPages: 604,
      status: 'finished',
      rating: 5,
      review: 'Loved it.\n\nAgain!',
      isbn: '9780441172719',
      importKey: '9780441172719',
      earlierReads: [],
    });
    expect(day(dune.finishedAt)).toBe('2024-03-15');
    expect(day(dune.addedAt)).toBe('2024-01-02');
    expect(hobbit).toMatchObject({
      status: 'want',
      rating: null,
      totalPages: 0,
      isbn: null,
      importKey: 'title:the hobbit|j r r tolkien',
    });
    expect(middlemarch.status).toBe('dnf');
    expect(current.status).toBe('reading');
  });
});

describe('StoryGraph', () => {
  const result = readImport(STORYGRAPH, TZ, NOW);
  if (!result.ok) throw new Error('read');
  const [piranesi, stopped, notYet] = result.books;

  it('keeps each date read: the latest on the book, the others as earlier reads', () => {
    expect(result.source).toBe('storygraph');
    expect(result.skipped).toBe(1);
    expect(piranesi).toMatchObject({
      status: 'finished',
      rating: 4.5,
      review: 'A house of "rooms".',
      isbn: '9781635575637',
    });
    expect(day(piranesi.startedAt)).toBe('2025-03-01');
    expect(day(piranesi.finishedAt)).toBe('2025-03-10');
    expect(piranesi.earlierReads).toHaveLength(1);
    expect(day(piranesi.earlierReads[0].startedAt)).toBe('2024-02-01');
    expect(day(piranesi.earlierReads[0].finishedAt)).toBe('2024-02-20');
  });

  it('a stop keeps its date; a book with no ISBN is known by its title and author', () => {
    expect(stopped).toMatchObject({
      status: 'dnf',
      author: 'A. Writer, B. Writer',
      isbn: null,
      importKey: 'title:stopped book|a writer',
      earlierReads: [],
    });
    expect(day(stopped.finishedAt)).toBe('2025-02-10');
    expect(notYet).toMatchObject({
      status: 'want',
      finishedAt: null,
      earlierReads: [],
    });
    expect(pileCounts(result.books)).toEqual({
      reading: 0,
      next: 0,
      want: 1,
      finished: 1,
      dnf: 1,
    });
  });
});

describe('planning an import', () => {
  const imported = (title: string, author: string, isbn: string | null) =>
    ({
      title,
      author,
      isbn,
      importKey: importKeyOf(title, author, isbn),
      totalPages: 0,
      status: 'want',
      startedAt: null,
      finishedAt: null,
      rating: null,
      review: null,
      earlierReads: [],
    } as unknown as ImportedBook);
  const own = (over: Partial<LibraryBook>) => over as LibraryBook;

  it('skips what the library has by key, ISBN or title and author, and repeats in the file', () => {
    const library = [
      own({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: null,
        importKey: null,
      }),
      own({ title: 'X', author: 'Y', isbn: '9781635575637', importKey: null }),
      own({ title: 'Z', author: 'W', isbn: null, importKey: '9780000000002' }),
    ];
    const plan = planImport(library, [
      imported('DUNE', 'Frank Herbert', '9780441172719'),
      imported('Piranesi', 'Susanna Clarke', '9781635575637'),
      imported('Other', 'One', '9780000000002'),
      imported('Fresh', 'Writer', null),
      imported('Fresh!', 'Writer', null),
    ]);
    expect(plan.add.map(b => b.title)).toEqual(['Fresh']);
    expect(plan.already).toBe(4);
  });

  it('fills the reader’s own copy, not the one a friend lent them', () => {
    const one = { title: 'Dune', author: 'Frank Herbert', isbn: null, importKey: null, status: 'want' as const, rating: null, review: null, totalPages: 412 };
    const lent = own({ ...one, id: 'lent', borrowed: true });
    const file = [{ ...imported('Dune', 'Frank Herbert', null), rating: 4 }];
    const plan = planImport([lent, own({ ...one, id: 'mine' })], file);
    expect(plan.fills.map(f => f.bookId)).toEqual(['mine']);
    expect(planImport([lent], file)).toMatchObject({ add: [], already: 1 });
  });
});

describe('filling books already here (2026-12-16)', () => {
  const DUNE = '9780441172719';
  const shelf = (over: Partial<LibraryBook>): LibraryBook => ({
    id: 'b1',
    isbn: null,
    title: 'Dune',
    author: '',
    totalPages: 0,
    binding: null,
    status: 'finished',
    addedAt: 1,
    finishedAt: null,
    pageFloor: 0,
    startedAt: null,
    rating: null,
    review: null,
    stoppedPage: null,
    dnfReason: null,
    importKey: importKeyOf('Dune', '', null),
    ...over,
  });
  const file = (over: Partial<ImportedBook>): ImportedBook => ({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 604,
    status: 'finished',
    addedAt: 5,
    startedAt: 50,
    finishedAt: 100,
    rating: 5,
    review: 'Loved it.',
    earlierReads: [],
    isbn: DUNE,
    importKey: DUNE,
    ...over,
  });

  it('a book with no author matches by title and gets only what it is missing', () => {
    const plan = planImport([shelf({})], [file({})]);
    expect(plan.add).toEqual([]);
    expect(plan.already).toBe(1);
    expect(plan.fills).toHaveLength(1);
    const [fill] = plan.fills;
    expect(fill.fields).toEqual([
      'author',
      'isbn',
      'pages',
      'rating',
      'review',
      'dates',
    ]);
    expect(fill.book).toMatchObject({
      id: 'b1',
      author: 'Frank Herbert',
      importKey: DUNE,
      isbn: null,
      totalPages: 604,
      rating: 5,
      review: 'Loved it.',
      finishedAt: 100,
      startedAt: 50,
      status: 'finished',
      addedAt: 1,
    });
  });

  it('never replaces anything the reader has', () => {
    const mine = shelf({
      author: 'F. Herbert',
      totalPages: 500,
      rating: 3,
      review: 'Mine.',
      finishedAt: 7,
      startedAt: 6,
      status: 'finished',
      importKey: '9780000000002',
    });
    const plan = planImport([mine], [file({ author: '' })]);
    expect(plan.already).toBe(1);
    expect(plan.fills).toEqual([]);
  });

  it('keeps the pile: a book on Want to read gets no finish date', () => {
    const plan = planImport([shelf({ status: 'want' })], [file({})]);
    expect(plan.fills[0].book).toMatchObject({
      status: 'want',
      finishedAt: null,
      startedAt: null,
    });
    expect(plan.fills[0].fields).not.toContain('dates');
  });

  it('the same title by another author is another book', () => {
    const plan = planImport(
      [shelf({ author: 'Someone Else', importKey: null })],
      [file({})],
    );
    expect(plan.add).toHaveLength(1);
    expect(plan.fills).toEqual([]);
  });

  it('matches by ISBN first, a camera ISBN too, and leaves a camera ISBN alone', () => {
    const plan = planImport(
      [shelf({ title: 'Dune Messiah', isbn: DUNE, importKey: null })],
      [file({})],
    );
    expect(plan.add).toEqual([]);
    expect(plan.fills[0].book).toMatchObject({
      isbn: DUNE,
      importKey: null,
      author: 'Frank Herbert',
    });
    expect(plan.fills[0].fields).not.toContain('isbn');
  });

  it('a placeholder title gets the real one', () => {
    const plan = planImport(
      [shelf({ title: `ISBN ${DUNE}`, importKey: DUNE })],
      [file({})],
    );
    expect(plan.fills[0].book.title).toBe('Dune');
    expect(plan.fills[0].fields[0]).toBe('title');
  });

  it('two books with that title and no author to tell them apart: left alone, not added', () => {
    const plan = planImport(
      [
        shelf({ id: 'a', author: 'Frank Herbert', importKey: null }),
        shelf({ id: 'b', author: 'Brian Herbert', importKey: null }),
      ],
      [
        file({
          author: '',
          isbn: null,
          importKey: importKeyOf('Dune', '', null),
        }),
      ],
    );
    expect(plan.add).toEqual([]);
    expect(plan.already).toBe(1);
    expect(plan.fills).toEqual([]);
  });

  it('an ISBN another book already holds is not given twice', () => {
    const plan = planImport(
      [shelf({ id: 'a' }), shelf({ id: 'b', title: 'Other', importKey: DUNE })],
      [file({ title: 'Dune', author: '', isbn: null }), file({})],
    );
    // The second row matches b by ISBN; a gets nothing it can't have.
    expect(plan.fills.find(f => f.bookId === 'a')?.book.importKey).not.toBe(
      DUNE,
    );
  });

  it('a page count below the pages already logged is left out', () => {
    const plan = planImport([shelf({ status: 'reading' })], [file({})], {
      pagesRead: { b1: 700 },
    });
    expect(plan.fills[0].fields).not.toContain('pages');
    expect(plan.fills[0].book.totalPages).toBe(0);
  });

  it('earlier reads come only for a book that has none', () => {
    const reads = [
      {
        startedAt: null,
        finishedAt: 10,
        stoppedPage: null,
        rating: null,
        review: null,
        reason: null,
      },
    ];
    const plan = planImport([shelf({})], [file({ earlierReads: reads })]);
    expect(plan.fills[0].reads).toEqual(reads);
    const again = planImport([shelf({})], [file({ earlierReads: reads })], {
      reads: [{ ...reads[0], bookId: 'b1', finishedAt: 3 }],
    });
    expect(again.fills[0].reads).toEqual([]);
  });

  it('a start date after the finish date is left out', () => {
    const plan = planImport(
      [shelf({ finishedAt: 40 })],
      [file({ startedAt: 50 })],
    );
    expect(plan.fills[0].book.startedAt).toBeNull();
  });

  it('an untouched Stoddle pick is never filled', () => {
    const plan = planImport([shelf({ pick: true })], [file({})]);
    expect(plan.already).toBe(1);
    expect(plan.fills).toEqual([]);
  });

  it('a book filled earlier in the file still matches later rows by its title alone', () => {
    const plan = planImport(
      [shelf({})],
      [
        file({}),
        file({
          author: '',
          isbn: null,
          importKey: importKeyOf('Dune', '', null),
        }),
      ],
    );
    expect(plan.add).toEqual([]);
    expect(plan.already).toBe(2);
    expect(plan.fills).toHaveLength(1);
  });

  it('a book twice in the file fills once', () => {
    const plan = planImport([shelf({})], [file({}), file({ rating: 1 })]);
    expect(plan.fills).toHaveLength(1);
    expect(plan.fills[0].book.rating).toBe(5);
    expect(plan.already).toBe(2);
  });
});
