// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  dateIn,
  isbnsIn,
  mergeBooks,
  readImportFiles,
  statusOf,
} from '../../src/domain/importAny';
import type { ImportFile } from '../../src/domain/importAny';
import { dateOf, planImport } from '../../src/domain/importCsv';
import type { LibraryBook } from '../../src/domain/library';

const TZ = 'Europe/London';
const NOW = Date.UTC(2026, 11, 15, 12);
const day = (ymd: string) => dateOf(ymd, TZ);

function books(...files: ImportFile[]) {
  const read = readImportFiles(files, TZ, NOW);
  if (!read.ok) throw new Error(read.error);
  return read.books;
}
const text = (body: string, name = 'f'): ImportFile => ({ name, text: body });
const titles = (...files: ImportFile[]) => books(...files).map(b => b.title);

// Made-up books with real, valid ISBNs.
const DUNE = '9780441172719';
const PIRANESI = '9781635575637';
const KINDRED = '9780807083697';

describe('ISBNs anywhere', () => {
  test('ISBN-10 and -13, with hyphens or spaces; bad check digits and dates are not ISBNs', () => {
    expect(
      isbnsIn(
        'ISBN 0-441-17271-7, also 978 1 63557 563 7; not 9780441172718 nor 2024-03-15',
      ),
    ).toEqual([DUNE, PIRANESI]);
    expect(isbnsIn('="0441172717"')).toEqual([DUNE]);
    expect(isbnsIn('2019 978-0-8070-8369-7')).toEqual([KINDRED]);
  });
});

describe('dates and piles', () => {
  test('a date that begins year, month, day; an Excel day; seconds or milliseconds', () => {
    expect(dateIn('2024-03-15T22:00:00Z', TZ)).toBe(day('2024/03/15'));
    expect(dateIn('2024/3/5', TZ)).toBe(day('2024/03/05'));
    expect(dateIn('45366', TZ)).toBe(day('2024/03/15'));
    expect(dateIn(String(Date.UTC(2024, 2, 15, 12) / 1000), TZ)).toBe(
      day('2024/03/15'),
    );
    expect(dateIn(String(Date.UTC(2024, 2, 15, 12)), TZ)).toBe(
      day('2024/03/15'),
    );
    expect(dateIn('15/03/2024', TZ)).toBeNull();
    expect(dateIn('320', TZ)).toBeNull();
  });

  test('piles by name', () => {
    expect(statusOf('read')).toBe('finished');
    expect(statusOf('Completed')).toBe('finished');
    expect(statusOf('currently-reading')).toBe('reading');
    expect(statusOf('to-read')).toBe('want');
    expect(statusOf('Did not finish')).toBe('dnf');
    expect(statusOf('dnf-2024')).toBe('dnf');
    expect(statusOf('favourites')).toBe('want');
  });
});

describe('JSON of any shape', () => {
  test('a title of numbers only is still a title: 1984, 2001, 11/22/63', () => {
    const file = JSON.stringify([
      { book: '1984', read_status: 'read' },
      { book: '2001', read_status: 'to-read' },
      { title: '11/22/63', read_status: 'to-read' },
      { book: 'Dune', read_status: 'to-read' },
    ]);
    expect(books(text(file)).map(b => b.title)).toEqual([
      '1984',
      '2001',
      '11/22/63',
      'Dune',
    ]);
  });

  test('a long number is an id, not a title', () => {
    const file = JSON.stringify([
      { book: '2767052', read_status: 'read' },
      { book: 'Dune', read_status: 'to-read' },
    ]);
    expect(books(text(file)).map(b => b.title)).toEqual(['Dune']);
  });

  test('a data-request style file: nested, "(not provided)", a status, a rating of 0', () => {
    const file = JSON.stringify({
      user: { name: 'Someone', email: 'x' },
      reviews: [
        {
          book: 'Piranesi',
          read_status: 'read',
          rating: 5,
          review: '(not provided)',
          ended_at: '2025-03-10 10:00:00 UTC',
          created_at: '2025-01-01 09:00:00 UTC',
        },
        { book: 'Dune', read_status: 'to-read', rating: 0, review: null },
      ],
    });
    const [piranesi, dune] = books(text(file));
    expect(piranesi).toMatchObject({
      title: 'Piranesi',
      status: 'finished',
      rating: 5,
      review: null,
      finishedAt: day('2025/03/10'),
      addedAt: day('2025/01/01'),
    });
    expect(dune).toMatchObject({ title: 'Dune', status: 'want', rating: null });
    expect(books(text(file))).toHaveLength(2);
  });

  test('books deep inside, with author objects and identifier lists', () => {
    const file = JSON.stringify({
      items: [
        {
          volumeInfo: {
            title: 'Kindred',
            authors: ['Octavia E. Butler'],
            industryIdentifiers: [
              { type: 'ISBN_10', identifier: '0807083690' },
              { type: 'ISBN_13', identifier: KINDRED },
            ],
            pageCount: 264,
          },
        },
        {
          book: {
            title: 'Dune',
            author: { name: 'Frank Herbert' },
            isbn: Number(DUNE),
          },
        },
      ],
    });
    expect(books(text(file))).toEqual([
      expect.objectContaining({
        title: 'Kindred',
        author: 'Octavia E. Butler',
        isbn: KINDRED,
        totalPages: 264,
      }),
      expect.objectContaining({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: DUNE,
      }),
    ]);
  });

  test('a list of other things is not books; a plain list of titles is', () => {
    expect(
      readImportFiles(
        [text(JSON.stringify([{ name: 'Ana' }, { name: 'Ben' }]))],
        TZ,
        NOW,
      ),
    ).toEqual({ ok: false, error: 'EMPTY' });
    expect(
      titles(text(JSON.stringify([{ title: 'Dune' }, { title: 'Kindred' }]))),
    ).toEqual(['Dune', 'Kindred']);
  });

  test('damaged JSON still gives its ISBNs', () => {
    expect(titles(text(`[{"title":"Dune","isbn":"${DUNE}"},{"ti`))).toEqual([
      `ISBN ${DUNE}`,
    ]);
  });
});

describe('tables', () => {
  test('any column names, semicolons or tabs', () => {
    expect(
      books(
        text(`Book Title;Writer;EAN;Shelf\nDune;Frank Herbert;${DUNE};read\n`),
      )[0],
    ).toMatchObject({
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: DUNE,
      status: 'finished',
    });
    expect(
      books(text(`Name\tAuthors\tPages\nKindred\tOctavia Butler\t264\n`))[0],
    ).toMatchObject({
      title: 'Kindred',
      author: 'Octavia Butler',
      totalPages: 264,
    });
  });

  test('a row with an empty ISBN cell is still a book', () => {
    expect(titles(text(`Title,ISBN\nDune,${DUNE}\nKindred,\n`))).toEqual([
      'Dune',
      'Kindred',
    ]);
  });

  test('no header: the ISBN column, the title column and the author beside it', () => {
    expect(
      books(
        text(`Dune,Frank Herbert,${DUNE}\nKindred,Octavia Butler,${KINDRED}\n`),
      ),
    ).toEqual([
      expect.objectContaining({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: DUNE,
      }),
      expect.objectContaining({
        title: 'Kindred',
        author: 'Octavia Butler',
        isbn: KINDRED,
      }),
    ]);
  });

  test('Excel rows, dates as day numbers', () => {
    const sheet: ImportFile = {
      name: 'books.xlsx',
      rows: [
        ['Title', 'ISBN13', 'Date Read'],
        ['Dune', DUNE, '45366'],
      ],
    };
    expect(books(sheet)[0]).toMatchObject({
      title: 'Dune',
      isbn: DUNE,
      status: 'finished',
      finishedAt: day('2024/03/15'),
    });
  });

  test('Goodreads and StoryGraph keep their own reader and name', () => {
    const read = readImportFiles(
      [
        text(
          `Title,Author,ISBN13,Exclusive Shelf\nDune,Frank Herbert,="${DUNE}",read\n`,
        ),
      ],
      TZ,
      NOW,
    );
    expect(read).toMatchObject({ ok: true, source: 'goodreads' });
  });
});

describe('XML and HTML', () => {
  test('elements and attributes', () => {
    const xml = `<?xml version="1.0"?><library><book isbn="${DUNE}"><title>Dune</title><author>Frank Herbert</author></book><book><title>Kindred &amp; more</title></book></library>`;
    expect(books(text(xml))).toEqual([
      expect.objectContaining({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: DUNE,
      }),
      expect.objectContaining({ title: 'Kindred & more' }),
    ]);
  });

  test('an HTML table', () => {
    const html = `<html><body><script>var title = 1;</script><table><tr><th>Title</th><th>Author</th></tr><tr><td><a href="#">Dune</a></td><td>Frank Herbert</td></tr></table></body></html>`;
    expect(books(text(html))[0]).toMatchObject({
      title: 'Dune',
      author: 'Frank Herbert',
    });
  });
});

describe('lists', () => {
  test('one book per line: bullets, numbers, "by", dashes, ISBNs anywhere', () => {
    const list = [
      'Books I own',
      '',
      '1. Dune by Frank Herbert',
      '- Kindred – Octavia Butler (ISBN: 978-0-8070-8369-7)',
      `* ${PIRANESI}`,
    ].join('\n');
    expect(books(text(list))).toEqual([
      expect.objectContaining({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: null,
      }),
      expect.objectContaining({
        title: 'Kindred',
        author: 'Octavia Butler',
        isbn: KINDRED,
      }),
      expect.objectContaining({
        title: `ISBN ${PIRANESI}`,
        author: '',
        isbn: PIRANESI,
      }),
    ]);
  });

  test('a list of titles only; titles beside fuller lines are kept', () => {
    expect(titles(text('Dune\nKindred\n'))).toEqual(['Dune', 'Kindred']);
    expect(titles(text('Dune\nKindred by Octavia Butler\n'))).toEqual([
      'Dune',
      'Kindred',
    ]);
  });

  test('a heading over a bulleted list is not a book', () => {
    expect(titles(text('My books\n- Dune\n- Kindred\n'))).toEqual([
      'Dune',
      'Kindred',
    ]);
  });

  test('non-Latin titles stay apart', () => {
    expect(titles(text('श्यामची आई\nययाति\n'))).toEqual([
      'श्यामची आई',
      'ययाति',
    ]);
  });

  test('nothing to find, or nothing readable, says so', () => {
    expect(readImportFiles([text('')], TZ, NOW)).toEqual({
      ok: false,
      error: 'EMPTY',
    });
    expect(
      readImportFiles([{ name: 'a.pdf', unreadable: true }], TZ, NOW),
    ).toEqual({ ok: false, error: 'UNREADABLE' });
  });
});

describe('several files', () => {
  test('the same book in two files is one: titles, authors and reads join; a shelf beats a state', () => {
    const json = text(
      JSON.stringify([
        {
          title: 'Dune',
          isbn: DUNE,
          state: 'reading',
          finished_at: '2020-01-05',
        },
      ]),
    );
    const csv = text(
      `Title,Author,Shelf,Date Read,Rating\nDune,Frank Herbert,read,2024-03-15,4\n`,
    );
    const [dune, ...rest] = books(json, csv);
    expect(rest).toEqual([]);
    expect(dune).toMatchObject({
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: DUNE,
      status: 'finished',
      rating: 4,
      finishedAt: day('2024/03/15'),
    });
    expect(dune.earlierReads.map(r => r.finishedAt)).toEqual([
      day('2020/01/05'),
    ]);
  });

  test('a placeholder title gives way to a real one', () => {
    expect(titles(text(DUNE), text(`Title,ISBN\nDune,${DUNE}\n`))).toEqual([
      'Dune',
    ]);
  });

  test('what was found', () => {
    const read = readImportFiles(
      [text(`${DUNE}\nKindred by Octavia Butler\n`)],
      TZ,
      NOW,
    );
    expect(read).toMatchObject({
      ok: true,
      source: 'files',
      found: {
        authors: true,
        isbns: true,
        dates: false,
        ratings: false,
        isbnOnly: 1,
      },
    });
  });

  test('mergeBooks keeps unrelated books apart', () => {
    const one = books(text('Dune\nKindred\n')).map(book => ({
      book,
      statusRank: 0 as const,
      dated: false,
    }));
    expect(mergeBooks(one)).toHaveLength(2);
  });
});

describe('planning against the library', () => {
  const owned = (title: string, importKey: string | null): LibraryBook =>
    ({ id: title, title, author: '', isbn: null, importKey } as LibraryBook);

  test('two non-Latin books with no author are both added, then not again', () => {
    const imported = books(text('श्यामची आई\nययाति\n'));
    expect(planImport([], imported).add).toHaveLength(2);
    const library = imported.map(b => owned(b.title, b.importKey));
    expect(planImport(library, imported)).toMatchObject({
      add: [],
      already: 2,
      fills: [],
    });
  });

  test('a key with an empty title, from before, blocks nothing', () => {
    const library = [owned('ययाति', 'title:|')];
    expect(planImport(library, books(text('श्यामची आई\n'))).add).toHaveLength(
      1,
    );
    // The book itself still matches by its title.
    expect(planImport(library, books(text('ययाति\n'))).already).toBe(1);
  });

  test('a book already here by ISBN is not added again, and gets its real title', () => {
    const library = [owned(`ISBN ${DUNE}`, DUNE)];
    const plan = planImport(library, books(text(`Title,ISBN\nDune,${DUNE}\n`)));
    expect(plan).toMatchObject({ add: [], already: 1 });
    expect(plan.fills.map(f => [f.book.title, f.fields])).toEqual([
      ['Dune', ['title']],
    ]);
  });
});
