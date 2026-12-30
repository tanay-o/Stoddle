// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  busyWaitMs,
  openLibraryDetailsUrl,
  parseOlWork,
  openLibraryEditionsUrl,
  openLibraryWorkUrl,
  parseEditions,
  pickEditions,
  openLibraryLanguage,
  languageName,
  parseWorkDescription,
  parseWorkHit,
  readableSubjects,
  openLibraryCoverUrl,
  openLibraryIsbnCoverUrl,
  openLibraryUrl,
  openLibraryBatchUrl,
  openLibraryUserAgent,
  parseOpenLibrary,
  parseOpenLibraryBatch,
  isIsbnCoverLimit,
  ISBN_BATCH_SIZE,
  openLibrarySearchUrl,
  parseSearch,
  openLibraryFindUrl,
  parseSearchPage,
  matchesBook,
  searchTries,
} from '../../src/domain/bookLookup';

const ISBN = '9780441172719';

describe('book lookup', () => {
  it('asks Open Library about the ISBN and nothing else', () => {
    expect(openLibraryUrl(ISBN)).toBe(
      'https://openlibrary.org/api/books?bibkeys=ISBN:9780441172719&format=json&jscmd=data',
    );
  });

  it('reads the title, authors and pages', () => {
    const json = {
      [`ISBN:${ISBN}`]: {
        title: '  Dune ',
        authors: [
          { name: 'Frank Herbert', url: 'x' },
          { name: 'Someone Else' },
        ],
        number_of_pages: 896,
      },
    };
    expect(parseOpenLibrary(json, ISBN)).toEqual({
      title: 'Dune',
      author: 'Frank Herbert, Someone Else',
      totalPages: 896,
      coverId: null,
    });
  });

  it('adds a short subtitle and leaves unknown pages empty', () => {
    const json = {
      [`ISBN:${ISBN}`]: {
        title: 'Sapiens',
        subtitle: 'A Brief History',
        number_of_pages: -3,
      },
    };
    expect(parseOpenLibrary(json, ISBN)).toEqual({
      title: 'Sapiens: A Brief History',
      author: '',
      totalPages: null,
      coverId: null,
    });
  });

  it('keeps the cover id, never the URL Open Library sent', () => {
    const json = {
      [`ISBN:${ISBN}`]: {
        title: 'Dune',
        cover: {
          small: 'https://covers.openlibrary.org/b/id/12345-S.jpg',
          medium: 'https://covers.openlibrary.org/b/id/12345-M.jpg',
        },
      },
    };
    expect(parseOpenLibrary(json, ISBN)?.coverId).toBe(12345);
    expect(openLibraryCoverUrl(12345)).toBe(
      'https://covers.openlibrary.org/b/id/12345-M.jpg',
    );
  });

  it('has no cover when the answer has none, or a strange one', () => {
    const withCover = (cover: unknown) =>
      parseOpenLibrary({ [`ISBN:${ISBN}`]: { title: 'Dune', cover } }, ISBN)
        ?.coverId;
    expect(withCover(undefined)).toBeNull();
    expect(withCover('https://covers.openlibrary.org/b/id/1-M.jpg')).toBeNull();
    expect(
      withCover({ medium: 'https://example.com/b/id/1-M.jpg' }),
    ).toBeNull();
    expect(
      withCover({ medium: 'https://covers.openlibrary.org/b/id/0-M.jpg' }),
    ).toBeNull();
    expect(
      withCover({
        medium: 'https://covers.openlibrary.org/b/isbn/97804-M.jpg',
      }),
    ).toBeNull();
    expect(
      withCover({ large: 'https://covers.openlibrary.org/b/id/77-L.jpg' }),
    ).toBe(77);
  });

  it('gives who published a book that has no author (2026-12-30)', () => {
    const read = (record: object) =>
      parseOpenLibrary({ 'ISBN:9780441172719': record }, '9780441172719');
    const publishers = [{ name: 'Himalayan Club' }];
    expect(read({ title: 'Himalayan Journal', publishers })?.author).toBe(
      'Himalayan Club',
    );
    expect(
      read({ title: 'Dune', publishers, authors: [{ name: 'Frank Herbert' }] })
        ?.author,
    ).toBe('Frank Herbert');
    // A search lists every edition's publishers: only one alone is surely its own.
    const found = (publisher: string[]) =>
      parseSearch({ docs: [{ title: 'Beowulf', publisher }] })[0]?.author;
    expect(found(['Himalayan Club'])).toBe('Himalayan Club');
    expect(found(['Penguin', 'Norton'])).toBe('');
  });

  it('finds nothing for an unknown ISBN or a strange answer', () => {
    expect(parseOpenLibrary({}, ISBN)).toBeNull();
    expect(parseOpenLibrary(null, ISBN)).toBeNull();
    expect(
      parseOpenLibrary({ [`ISBN:${ISBN}`]: { title: 4 } }, ISBN),
    ).toBeNull();
  });
});

describe('search by title and author', () => {
  it('sends only the title and author, and asks for no ISBN', () => {
    const url = openLibrarySearchUrl(
      ' The Left Hand of Darkness ',
      'Ursula K. Le Guin',
    );
    expect(url).toBe(
      'https://openlibrary.org/search.json?title=The%20Left%20Hand%20of%20Darkness&author=Ursula%20K.%20Le%20Guin&fields=key,title,author_name,number_of_pages_median,cover_i,publisher,language,editions,editions.title,editions.cover_i,editions.number_of_pages,editions.language&limit=5',
    );
    expect(url).not.toContain('isbn');
    expect(openLibrarySearchUrl('Dune', ' ')).not.toContain('author=');
    expect(openLibrarySearchUrl('A&B=C', '')).toContain('title=A%26B%3DC&');
  });

  it('reads up to five books, skipping any without a title', () => {
    const docs = [
      {
        title: 'Dune',
        author_name: ['Frank Herbert'],
        number_of_pages_median: 604,
        cover_i: 11481354,
      },
      { title: '  ', author_name: ['Nobody'] },
      { title: 'Dune Messiah', author_name: 'not a list', cover_i: -1 },
      { title: 'Dune', number_of_pages_median: 0.5 },
      ...Array.from({ length: 5 }, (_, i) => ({ title: `More ${i}` })),
    ];
    const found = parseSearch({ numFound: 9, docs });
    expect(found).toHaveLength(4);
    expect(found[0]).toEqual({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 604,
      coverId: 11481354,
    });
    expect(found[1]).toEqual({
      title: 'Dune Messiah',
      author: '',
      totalPages: null,
      coverId: null,
    });
    expect(found[2].totalPages).toBeNull();
    // Who published it, for a book with no author (2026-12-30).
    expect(
      parseSearch({
        docs: [{ title: 'Himalayan Journal', publisher: ['Himalayan Club'] }],
      })[0]?.publishers,
    ).toEqual(['Himalayan Club']);
    expect(parseSearch(null)).toEqual([]);
    expect(parseSearch({ docs: 'none' })).toEqual([]);
  });
});

describe('the edition a search found (2026-12-30)', () => {
  const work = {
    title: 'Livro do Desassossego',
    author_name: ['Fernando Pessoa'],
    number_of_pages_median: 500,
    cover_i: 900685,
  };
  const read = (edition: object) =>
    parseSearch({ docs: [{ ...work, editions: { docs: [edition] } }] })[0];

  it('names a translated book as it was asked for, with its own cover and pages', () => {
    expect(
      read({
        title: 'The book of disquiet',
        cover_i: 77,
        number_of_pages: 262,
      }),
    ).toEqual({
      title: 'The book of disquiet',
      author: 'Fernando Pessoa',
      totalPages: 262,
      coverId: 77,
    });
  });

  it("falls back to the work's cover and pages", () => {
    expect(read({ title: 'The book of disquiet' })).toMatchObject({
      totalPages: 500,
      coverId: 900685,
    });
  });

  it("keeps the work's own when the title is the same", () => {
    expect(read({ title: 'Livro do desassossego', cover_i: 77 })).toMatchObject(
      { title: 'Livro do Desassossego', coverId: 900685 },
    );
  });
});

describe('book details', () => {
  it('finds the work by ISBN when there is one, sending only the ISBN', () => {
    const url = openLibraryDetailsUrl({
      isbn: '978-0-441-17271-9',
      title: 'Dune',
      author: 'Frank Herbert',
    });
    expect(url).toBe(
      'https://openlibrary.org/search.json?isbn=9780441172719&fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position&limit=1',
    );
  });

  it('falls back to the title and author without an ISBN', () => {
    expect(
      openLibraryDetailsUrl({ isbn: null, title: 'The Hobbit', author: '' }),
    ).toBe(
      'https://openlibrary.org/search.json?title=The%20Hobbit&fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position,author_name,language,editions,editions.title,editions.cover_i,editions.number_of_pages,editions.language&limit=5',
    );
  });

  it('only ever builds a work URL from a work key', () => {
    expect(openLibraryWorkUrl('/works/OL893415W')).toBe(
      'https://openlibrary.org/works/OL893415W.json',
    );
    expect(openLibraryWorkUrl('https://evil.example/works/OL1W')).toBeNull();
    expect(openLibraryWorkUrl('/works/OL1W/../../x')).toBeNull();
  });

  it('only ever builds an editions URL from a work key', () => {
    expect(openLibraryEditionsUrl('/works/OL82563W')).toBe(
      'https://openlibrary.org/works/OL82563W/editions.json?limit=1000',
    );
    expect(
      openLibraryEditionsUrl('https://evil.example/works/OL1W'),
    ).toBeNull();
    expect(openLibraryEditionsUrl('/works/OL1W/../../x')).toBeNull();
  });

  it('lists each edition cover once, with its edition key and year, skipping anything that is not a cover', () => {
    expect(
      parseEditions({
        entries: [
          { key: '/books/OL1M', covers: [11, 22], publish_date: 'March 1965' },
          { key: '/books/OL2M', covers: [22, -1, 0, 'x', 1.5] },
          { key: '/books/OL3M', title: 'No covers' },
          null,
          { key: '/books/OL4M', covers: [33], publish_date: 'n.d.' },
          { covers: [44] },
        ],
      }),
    ).toEqual([
      { editionKey: '/books/OL1M', coverId: 11, year: 1965 },
      { editionKey: '/books/OL1M#22', coverId: 22, year: 1965 },
      { editionKey: '/books/OL4M', coverId: 33, year: null },
      { editionKey: 'cover:44', coverId: 44, year: null },
    ]);
    expect(parseEditions({})).toEqual([]);
    expect(parseEditions(null)).toEqual([]);
  });

  it('keeps what an edition says about itself: publisher, language, pages and ISBN', () => {
    expect(
      parseEditions({
        entries: [
          {
            key: '/books/OL1M',
            covers: [11],
            publish_date: '1990',
            publishers: ['  Ace Books ', 'Other'],
            languages: [{ key: '/languages/eng' }],
            number_of_pages: 535,
            isbn_13: ['9780441172719'],
            isbn_10: ['0441172717'],
          },
          {
            key: '/books/OL2M',
            covers: [12],
            isbn_10: ['0441172717'],
            number_of_pages: -3,
            languages: ['eng'],
          },
        ],
      }),
    ).toEqual([
      {
        editionKey: '/books/OL1M',
        coverId: 11,
        year: 1990,
        publisher: 'Ace Books',
        language: 'eng',
        pages: 535,
        isbn: '9780441172719',
      },
      {
        editionKey: '/books/OL2M',
        coverId: 12,
        year: null,
        isbn: '0441172717',
      },
    ]);
  });

  it('reads the first hit: work key, first publisher, year, subjects without repeats', () => {
    expect(
      parseWorkHit({
        docs: [
          {
            key: '/works/OL893415W',
            first_publish_year: 1965,
            publisher: ['Chilton Books', 'Ace'],
            subject: [
              'Science fiction',
              'science fiction',
              'Dune (Imaginary place)',
            ],
          },
        ],
      }),
    ).toEqual({
      workKey: '/works/OL893415W',
      coverId: null,
      publisher: 'Chilton Books',
      published: '1965',
      subjects: ['Science fiction', 'Dune (Imaginary place)'],
      title: null,
      series: null,
    });
    expect(parseWorkHit({ docs: [] })).toBeNull();
    expect(
      parseWorkHit({ docs: [{ key: '/books/OL1M' }] })?.workKey,
    ).toBeNull();
  });

  it('knows a translated work by the edition that was asked for (2026-12-30)', () => {
    const json = {
      docs: [
        {
          key: '/works/OL3W',
          title: 'Disparition',
          author_name: ['Georges Perec'],
          cover_i: 1,
          editions: { docs: [{ title: 'A void', cover_i: 914701 }] },
        },
      ],
    };
    expect(
      parseWorkHit(json, hit => matchesBook(hit, 'A Void', 'Georges Perec')),
    ).toMatchObject({ workKey: '/works/OL3W', coverId: 914701 });
  });

  it('takes the first hit that is the book, when told how to know it (2026-12-30)', () => {
    const json = {
      docs: [
        { key: '/works/OL1W', title: 'A Caveat for Parsons Howlet' },
        {
          key: '/works/OL2W',
          title: 'The Book of Disquiet',
          author_name: ['Fernando Pessoa'],
        },
      ],
    };
    const isIt = (hit: { title: string; author: string }) =>
      matchesBook(hit, 'The Book of Disquiet', 'Fernando Pessoa');
    expect(parseWorkHit(json, isIt)?.workKey).toBe('/works/OL2W');
    expect(parseWorkHit(json, () => false)).toBeNull();
  });

  it("reads the work's cover id, and only a whole positive number", () => {
    expect(
      parseWorkHit({ docs: [{ key: '/works/OL1W', cover_i: 12345 }] })
        ?.coverId,
    ).toBe(12345);
    for (const bad of [0, -3, 1.5, '12345', null]) {
      expect(
        parseWorkHit({ docs: [{ key: '/works/OL1W', cover_i: bad }] })
          ?.coverId,
      ).toBeNull();
    }
  });

  it('leaves out machine tags among the subjects', () => {
    expect(
      parseWorkHit({
        docs: [
          {
            key: '/works/OL1W',
            subject: [
              'hard science-fiction',
              'nyt:hardcover-fiction=2021-05-23',
              'New York Times bestseller',
            ],
          },
        ],
      })?.subjects,
    ).toEqual(['hard science-fiction', 'New York Times bestseller']);
    // Details saved before the filter are cleaned where they show.
    expect(
      readableSubjects(['Fiction', 'nyt:combined-print=2021-06-06', 'x=y']),
    ).toEqual(['Fiction']);
  });

  it('reads a description as text or as { value }, keeping paragraphs', () => {
    expect(
      parseWorkDescription({ description: 'One.\n\n  Two   lines.' }),
    ).toBe('One.\n\nTwo lines.');
    expect(
      parseWorkDescription({
        description: { type: '/type/text', value: 'Hi' },
      }),
    ).toBe('Hi');
    expect(parseWorkDescription({})).toBeNull();
    expect(
      parseWorkDescription({ description: 'x'.repeat(3000) })!.length,
    ).toBe(2000);
  });
});

describe('pickEditions: at most ten covers worth unlocking', () => {
  const ed = (
    coverId: number,
    year: number | null,
    more: { publisher?: string; language?: string } = {},
  ) => ({ editionKey: `/books/OL${coverId}M`, coverId, year, ...more });

  it('the device language maps to Open Library codes', () => {
    expect(openLibraryLanguage('en-GB')).toBe('eng');
    expect(openLibraryLanguage('fr')).toBe('fre');
    expect(openLibraryLanguage('de-DE')).toBe('ger');
    expect(openLibraryLanguage('xx')).toBeNull();
    expect(languageName('fre')).toBe('French');
    expect(languageName('wel')).toBe('wel');
  });

  it('names and prefers the Indian languages a profile can list', () => {
    const codes = [
      ['hi', 'hin', 'Hindi'],
      ['bn', 'ben', 'Bengali'],
      ['mr', 'mar', 'Marathi'],
      ['ta', 'tam', 'Tamil'],
      ['te', 'tel', 'Telugu'],
      ['ml', 'mal', 'Malayalam'],
      ['gu', 'guj', 'Gujarati'],
      ['kn', 'kan', 'Kannada'],
      ['ur', 'urd', 'Urdu'],
      ['pa', 'pan', 'Punjabi'],
      ['or', 'ori', 'Odia'],
      ['as', 'asm', 'Assamese'],
      ['mai', 'mai', 'Maithili'],
      ['sa', 'san', 'Sanskrit'],
      ['ne', 'nep', 'Nepali'],
      ['kok', 'kok', 'Konkani'],
      ['doi', 'doi', 'Dogri'],
    ] as const;
    for (const [device, code, name] of codes) {
      expect(openLibraryLanguage(`${device}-IN`)).toBe(code);
      expect(languageName(code)).toBe(name);
    }
    // Only whole codes count: Santali is not Sanskrit.
    expect(openLibraryLanguage('sat_IN')).toBeNull();
  });

  it('keeps a short list as it is, in the order the years came', () => {
    expect(
      pickEditions([ed(3, 2001), ed(1, 1965), ed(2, null)], {
        max: 10,
        language: 'eng',
      }).map(e => e.coverId),
    ).toEqual([1, 3, 2]);
  });

  it('takes the first edition, then spreads the rest across the decades', () => {
    const many = [
      ...Array.from({ length: 12 }, (_, i) => ed(100 + i, 2010 + (i % 5))),
      ed(1, 1965),
      ed(2, 1977),
      ed(3, 1984),
      ed(4, 1999),
    ];
    const picked = pickEditions(many, { max: 6, language: 'eng' });
    expect(picked).toHaveLength(6);
    expect(picked[0]!.coverId).toBe(1);
    const decades = new Set(picked.map(e => Math.floor(e.year! / 10)));
    expect(decades.size).toBe(5);
  });

  it('prefers editions in your language within a decade', () => {
    const picked = pickEditions(
      [
        ed(1, 1965),
        ed(2, 2001, { language: 'fre' }),
        ed(3, 2002, { language: 'eng' }),
      ],
      { max: 2, language: 'eng' },
    );
    expect(picked.map(e => e.coverId)).toEqual([1, 3]);
  });

  it('skips a near copy: the same year from the same publisher', () => {
    const picked = pickEditions(
      [
        ed(1, 1990, { publisher: 'Ace' }),
        ed(2, 1990, { publisher: 'ace' }),
        ed(3, 1990, { publisher: 'Gollancz' }),
      ],
      { max: 10, language: 'eng' },
    );
    expect(picked.map(e => e.coverId)).toEqual([1, 3]);
  });

  it('always keeps the editions already unlocked, even past the limit', () => {
    const all = Array.from({ length: 30 }, (_, i) => ed(i + 1, 1950 + i));
    const picked = pickEditions(all, {
      max: 3,
      language: 'eng',
      keep: new Set([25, 26, 27, 28]),
    });
    expect(picked.map(e => e.coverId).sort((a, b) => a - b)).toEqual([
      25, 26, 27, 28,
    ]);
    const roomy = pickEditions(all, {
      max: 10,
      language: 'eng',
      keep: new Set([25]),
    });
    expect(roomy).toHaveLength(10);
    expect(roomy.some(e => e.coverId === 25)).toBe(true);
  });
});

describe('matchesBook: whether a search hit is the book asked for (0.11.0)', () => {
  test('same title and author, ignoring case, accents, punctuation and a leading "The"', () => {
    expect(
      matchesBook(
        { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin' },
        'left hand of darkness',
        'ursula le guin',
      ),
    ).toBe(true);
    expect(
      matchesBook(
        { title: 'Cien años de soledad', author: 'Gabriel García Márquez' },
        'Cien anos de soledad',
        'Gabriel Garcia Marquez',
      ),
    ).toBe(true);
  });
  test('a subtitle on either side still matches', () => {
    expect(
      matchesBook(
        { title: 'Dune: Deluxe Edition', author: 'Frank Herbert' },
        'Dune',
        'Frank Herbert',
      ),
    ).toBe(true);
  });
  test('another author or another title does not', () => {
    expect(
      matchesBook(
        { title: 'Dune', author: 'Brian Herbert' },
        'Dune',
        'Frank Herbert',
      ),
    ).toBe(false);
    expect(
      matchesBook(
        { title: 'Dune Messiah', author: 'Frank Herbert' },
        'Dune',
        'Frank Herbert',
      ),
    ).toBe(false);
  });
  test('with no author asked for, the title alone decides', () => {
    expect(
      matchesBook({ title: 'Dune', author: 'Frank Herbert' }, 'Dune', ''),
    ).toBe(true);
  });
  test('titles in other scripts are compared, not dropped (2026-12-30)', () => {
    expect(
      matchesBook({ title: 'गोदान', author: '' }, 'ययाति', ''),
    ).toBe(false);
    expect(
      matchesBook({ title: '告白', author: '湊かなえ' }, '告白', '湊かなえ'),
    ).toBe(true);
    expect(
      matchesBook({ title: '告白', author: '町田康' }, '告白', '湊かなえ'),
    ).toBe(false);
  });
  test('a title with no letters matches nothing', () => {
    expect(matchesBook({ title: '!!!', author: '' }, '???', '')).toBe(false);
  });
  test('an article put last is still the same title', () => {
    expect(
      matchesBook(
        { title: 'The Mirror of the Sea', author: 'Joseph Conrad' },
        'Mirror of the Sea, The',
        'Conrad, Joseph',
      ),
    ).toBe(true);
  });
  test('Devanagari matches the same book in Latin letters, either way round', () => {
    const latin = { title: 'Syāmacī āī', author: 'Sane Guruji' };
    expect(matchesBook(latin, 'श्यामची आई', 'साने गुरुजी')).toBe(true);
    expect(matchesBook(latin, 'श्यामची आई', 'प्रेमचंद')).toBe(false);
    expect(
      matchesBook(
        { title: 'श्यामची आई', author: 'साने गुरुजी' },
        'Shyamchi Aai',
        'Sane Guruji',
      ),
    ).toBe(true);
    expect(
      matchesBook(
        { title: 'Yayāti', author: 'Khāṇḍekara, Vi. Sa.' },
        'ययाति',
        'वि. स. खांडेकर',
      ),
    ).toBe(true);
  });
  test('a book known by who published it matches on the publisher', () => {
    const journal = {
      title: 'The Himalayan Journal',
      author: '',
      publishers: ['OUP India', 'Himalayan Club'],
    };
    expect(matchesBook(journal, 'Himalayan Journal', 'Himalayan Club')).toBe(
      true,
    );
    expect(matchesBook(journal, 'Himalayan Journal', 'Alpine Club')).toBe(
      false,
    );
  });
});

describe('searchTries: what is asked, in turn, until a book matches (2026-12-30)', () => {
  test('title and author, the title alone, then all the words', () => {
    expect(searchTries('Piranesi', 'S. Clark')).toEqual([
      { title: 'Piranesi', author: 'S. Clark' },
      { title: 'Piranesi', author: '' },
      { words: 'Piranesi S. Clark' },
    ]);
  });
  test('a title with a subtitle, brackets or its article last is asked for plainly too', () => {
    expect(
      searchTries('The Hearing Trumpet (Penguin Classics)', 'Carrington'),
    ).toEqual([
      { title: 'The Hearing Trumpet (Penguin Classics)', author: 'Carrington' },
      { title: 'The Hearing Trumpet', author: 'Carrington' },
      { title: 'The Hearing Trumpet', author: '' },
      { words: 'The Hearing Trumpet Carrington' },
    ]);
    expect(searchTries('Mirror of the Sea, The', '')[1]).toEqual({
      title: 'The Mirror of the Sea',
      author: '',
    });
    expect(searchTries('Ka: Stories of Gods', '')[1]).toEqual({
      title: 'Ka',
      author: '',
    });
  });
  test('without an author, the title, then its words', () => {
    expect(searchTries('The Book of Disquiet', '')).toEqual([
      { title: 'The Book of Disquiet', author: '' },
      { words: 'The Book of Disquiet' },
    ]);
  });
  test('Devanagari is asked for in Latin letters as well', () => {
    expect(searchTries('ययाति', 'वि. स. खांडेकर')).toEqual([
      { title: 'ययाति', author: 'वि. स. खांडेकर' },
      { words: 'yayati vi. sa. khandekara' },
      { words: 'yayati' },
      { title: 'ययाति', author: '' },
    ]);
  });
  test('in the background, two at most, the likeliest', () => {
    expect(searchTries('Piranesi', 'S. Clark', true)).toEqual([
      { title: 'Piranesi', author: 'S. Clark' },
      { words: 'Piranesi S. Clark' },
    ]);
    expect(searchTries('ययाति', 'वि. स. खांडेकर', true)).toEqual([
      { title: 'ययाति', author: 'वि. स. खांडेकर' },
      { words: 'yayati' },
    ]);
  });
  test('nothing is asked for without a title', () => {
    expect(searchTries('  ', 'Frank Herbert')).toEqual([]);
  });
});

describe('busyWaitMs', () => {
  test('follows Retry-After in seconds', () => {
    expect(busyWaitMs(0, '30')).toBe(30_000);
    expect(busyWaitMs(2, ' 0 ')).toBe(0);
  });
  test('waits longer each time without one', () => {
    expect(busyWaitMs(0, null)).toBe(5_000);
    expect(busyWaitMs(1, null)).toBe(15_000);
    expect(busyWaitMs(2, null)).toBe(45_000);
    expect(busyWaitMs(9, null)).toBe(45_000);
  });
  test('ignores a Retry-After that is a date or nonsense', () => {
    expect(busyWaitMs(0, 'Wed, 21 Oct 2026 07:28:00 GMT')).toBe(5_000);
    expect(busyWaitMs(0, '')).toBe(5_000);
  });
  test('gives up on a wait too long to sit through', () => {
    expect(busyWaitMs(0, '3600')).toBeNull();
  });
});

describe('openLibraryIsbnCoverUrl', () => {
  it("asks the covers server for an ISBN's cover, and for no stand-in picture", () => {
    expect(openLibraryIsbnCoverUrl('978-0-441-17271-9')).toBe(
      'https://covers.openlibrary.org/b/isbn/9780441172719-M.jpg?default=false',
    );
    expect(openLibraryIsbnCoverUrl('044117271x')).toBe(
      'https://covers.openlibrary.org/b/isbn/044117271X-M.jpg?default=false',
    );
  });

  it('is null for anything that is not an ISBN', () => {
    expect(openLibraryIsbnCoverUrl(null)).toBeNull();
    expect(openLibraryIsbnCoverUrl('')).toBeNull();
    expect(openLibraryIsbnCoverUrl('12345')).toBeNull();
    expect(openLibraryIsbnCoverUrl('../b/id/1')).toBeNull();
  });
});

describe('openLibraryUserAgent (2026-12-16)', () => {
  it('names Stoddle, its version and how to reach its maker', () => {
    expect(
      openLibraryUserAgent(
        '1.0.0',
        'https://github.com/tanay-o/Stoddle',
        'report@getdankat.com',
      ),
    ).toBe(
      'Stoddle/1.0.0 (https://github.com/tanay-o/Stoddle; report@getdankat.com)',
    );
    expect(
      openLibraryUserAgent('1.0.0', 'https://github.com/tanay-o/Stoddle', null),
    ).toBe('Stoddle/1.0.0 (https://github.com/tanay-o/Stoddle)');
  });
});

describe('batched ISBN lookups (2026-12-16)', () => {
  it('asks about many ISBNs in one request, each once, as digits', () => {
    expect(openLibraryBatchUrl(['978-0-441-17271-9', ISBN, '0441172717'])).toBe(
      'https://openlibrary.org/api/books?bibkeys=ISBN:9780441172719,ISBN:0441172717&format=json&jscmd=data',
    );
  });

  it('asks about at most ISBN_BATCH_SIZE, and nothing that is not an ISBN', () => {
    const many = Array.from(
      { length: 30 },
      (_, i) => `978000000${String(i).padStart(4, '0')}`,
    );
    const url = openLibraryBatchUrl(many) ?? '';
    expect(url.match(/ISBN:/g)).toHaveLength(ISBN_BATCH_SIZE);
    expect(openLibraryBatchUrl(['nope', '../b/id/1'])).toBeNull();
  });

  it('reads each book by the ISBN as it was asked for, and leaves out the unknown', () => {
    const found = parseOpenLibraryBatch(
      {
        'ISBN:9780441172719': {
          title: 'Dune',
          authors: [{ name: 'Frank Herbert' }],
          cover: { medium: 'https://covers.openlibrary.org/b/id/15110282-M.jpg' },
        },
      },
      ['978-0-441-17271-9', '9780141439549'],
    );
    expect(found).toEqual({
      '978-0-441-17271-9': {
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: null,
        coverId: 15110282,
      },
    });
  });
});

describe('isIsbnCoverLimit', () => {
  it('is the covers server refusing, not a missing cover or a failure', () => {
    expect(isIsbnCoverLimit(403)).toBe(true);
    expect(isIsbnCoverLimit(429)).toBe(true);
    expect(isIsbnCoverLimit(404)).toBe(false);
    expect(isIsbnCoverLimit(503)).toBe(false);
  });
});

describe('a book\'s own Open Library ID (2026-12-16)', () => {
  it('reads an ID, a key or a pasted link, and nothing else', () => {
    expect(parseOlWork('OL45804W')).toBe('OL45804W');
    expect(parseOlWork(' ol45804w ')).toBe('OL45804W');
    expect(parseOlWork('/works/OL45804W')).toBe('OL45804W');
    expect(parseOlWork('https://openlibrary.org/works/OL45804W/The_Hobbit')).toBe('OL45804W');
    expect(parseOlWork('openlibrary.org/works/OL45804W.json')).toBe('OL45804W');
    expect(parseOlWork('OL45804M')).toBeNull();
    expect(parseOlWork('https://evil.example/works/OL1W')).toBeNull();
    expect(parseOlWork('OL1W; drop')).toBeNull();
    expect(parseOlWork('')).toBeNull();
  });

  it('finds the work by its key, before the ISBN or the title', () => {
    expect(
      openLibraryDetailsUrl({
        isbn: '9780441172719',
        title: 'Dune',
        author: 'Frank Herbert',
        olWork: 'OL893415W',
      }),
    ).toBe(
      'https://openlibrary.org/search.json?q=key%3A%2Fworks%2FOL893415W&fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position&limit=1',
    );
    expect(
      openLibraryDetailsUrl({ isbn: null, title: 'Dune', author: '', olWork: 'bad' }),
    ).toContain('title=Dune');
  });
});

describe('Search (F25)', () => {
  it('sends only the words typed and the page, or an ISBN as an ISBN', () => {
    const fields =
      'fields=key,title,author_name,number_of_pages_median,cover_i,publisher,first_publish_year,language,editions,editions.title,editions.cover_i,editions.number_of_pages,editions.language';
    expect(openLibraryFindUrl(' dune & co ', 2)).toBe(
      `https://openlibrary.org/search.json?q=dune%20%26%20co&${fields}&page=2&limit=5`,
    );
    expect(openLibraryFindUrl('978-0-441-17271-9', 1)).toBe(
      `https://openlibrary.org/search.json?isbn=9780441172719&${fields}&page=1&limit=5`,
    );
    // The book's language is asked for back; the phone's is never sent.
    const [query, asksBack] = openLibraryFindUrl('dune', 1).split('&fields=');
    expect(query).toBe('https://openlibrary.org/search.json?q=dune');
    expect(asksBack).not.toMatch(/lang(uage)?=/);
  });

  it('asks for words in Devanagari in both spellings at once (2026-12-30)', () => {
    const asked = (query: string) =>
      decodeURIComponent(openLibraryFindUrl(query, 2)).split('&')[0];
    expect(asked('गोदान')).toBe(
      'https://openlibrary.org/search.json?q=(गोदान) OR (godana)',
    );
    expect(asked('गोदान (हिंदी')).toContain('q=(गोदान हिंदी) OR (godana hindi)');
  });

  it('reads five books, each with its work and year, and how many there are', () => {
    const doc = {
      key: '/works/OL893414W',
      title: 'Dune',
      author_name: ['Frank Herbert'],
      number_of_pages_median: 604,
      cover_i: 7,
      first_publish_year: 1965,
    };
    const page = parseSearchPage({
      numFound: 49534,
      docs: [doc, { title: 4 }, { title: 'Bare', key: '/books/OL1M' }],
    });
    expect(page.total).toBe(49534);
    expect(page.hits).toEqual([
      {
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 604,
        coverId: 7,
        workId: 'OL893414W',
        year: '1965',
      },
      {
        title: 'Bare',
        author: '',
        totalPages: null,
        coverId: null,
        workId: null,
        year: null,
      },
    ]);
    expect(
      parseSearchPage({ numFound: 9, docs: Array(9).fill(doc) }).hits,
    ).toHaveLength(5);
    expect(parseSearchPage(null)).toEqual({ hits: [], total: 0 });
  });

  it('leaves the Markdown out of a description', () => {
    expect(
      parseWorkDescription({
        description: '**Book Two**\r\n\r\nSee [the series](https://x.org/a).',
      }),
    ).toBe('Book Two\n\nSee the series.');
  });
});
