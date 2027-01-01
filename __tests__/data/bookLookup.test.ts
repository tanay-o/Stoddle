// SPDX-License-Identifier: AGPL-3.0-or-later
import NetInfo from '@react-native-community/netinfo';

import {
  connection,
  openLibrary,
  setLookupPace,
  toLookupError,
  watchLookupWait,
} from '../../src/data/bookLookup';
import {
  openLibraryDetailsUrl,
  openLibraryEditionsUrl,
  openLibraryFindUrl,
  openLibrarySearchUrl,
} from '../../src/domain/bookLookup';
import { NO_FACTS } from '../../src/domain/editionFacts';

const fetchState = NetInfo.fetch as jest.Mock;
const configure = NetInfo.configure as jest.Mock;

test('an iPhone on Wi-Fi counts as online, though NetInfo says the internet is unreachable', async () => {
  // What iOS reports with the reachability pings off: connected, `isInternetReachable` forced false.
  fetchState.mockResolvedValueOnce({
    type: 'wifi',
    isConnected: true,
    isInternetReachable: false,
  });
  await expect(openLibrary.online()).resolves.toBe(true);
});

test('a phone with no network is offline', async () => {
  fetchState.mockResolvedValueOnce({
    type: 'none',
    isConnected: false,
    isInternetReachable: false,
  });
  await expect(openLibrary.online()).resolves.toBe(false);
});

test('checking sends nothing: NetInfo never pings a server', async () => {
  await openLibrary.online();
  expect(configure).toHaveBeenCalledTimes(1);
  const config = configure.mock.calls[0][0];
  expect(config.reachabilityShouldRun()).toBe(false);
  expect(config.shouldFetchWiFiSSID).toBe(false);
});

test('toLookupError keeps a sorted error and sorts anything else', () => {
  const sorted = toLookupError(new TypeError('Network request failed'));
  expect(sorted.kind).toBe('network');
  expect(toLookupError(sorted)).toBe(sorted);
  expect(toLookupError('weird').kind).toBe('server');
});

test('connection reads Wi-Fi, mobile data or offline from the phone', async () => {
  fetchState.mockResolvedValueOnce({ type: 'wifi', isConnected: true });
  await expect(connection()).resolves.toBe('wifi');
  fetchState.mockResolvedValueOnce({ type: 'cellular', isConnected: true });
  await expect(connection()).resolves.toBe('cellular');
  fetchState.mockResolvedValueOnce({ type: 'ethernet', isConnected: true });
  await expect(connection()).resolves.toBe('other');
  fetchState.mockResolvedValueOnce({ type: 'none', isConnected: false });
  await expect(connection()).resolves.toBe('offline');
});

describe('find', () => {
  const ISBN = '9780441172719';
  const answer = (cover?: unknown) => ({
    [`ISBN:${ISBN}`]: {
      title: 'Dune',
      authors: [{ name: 'Frank Herbert' }],
      number_of_pages: 896,
      ...(cover ? { cover } : {}),
    },
  });
  const COVER = {
    medium: 'https://covers.openlibrary.org/b/id/15110282-M.jpg',
  };

  function reply(
    body: unknown,
    {
      ok = true,
      type = 'application/json',
      url = '',
      size = 20_000,
    }: { ok?: boolean; type?: string; url?: string; size?: number } = {},
  ) {
    return {
      ok,
      status: ok ? 200 : 500,
      url,
      headers: { get: () => type },
      json: async () => body,
      blob: async () => ({ size, body }),
    };
  }

  const refused = (status: number) => ({
    ok: false,
    status,
    url: '',
    headers: { get: () => 'text/html' },
    json: async () => ({}),
    blob: async () => ({ size: 0, body: '' }),
  });

  let fetchMock: jest.Mock;
  const realFetch = globalThis.fetch;
  const realReader = (globalThis as any).FileReader;

  beforeEach(() => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as any;
    setLookupPace(0);
    (globalThis as any).FileReader = class {
      result: string | null = null;
      onload: () => void = () => {};
      onerror: () => void = () => {};
      readAsDataURL(blob: { body: string }) {
        this.result = blob.body;
        this.onload();
      }
    };
  });

  afterAll(() => {
    globalThis.fetch = realFetch;
    (globalThis as any).FileReader = realReader;
  });

  test('details: the work by ISBN, then its description by the work id, and nothing else', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({
          docs: [
            {
              key: '/works/OL893415W',
              first_publish_year: 1965,
              publisher: ['Chilton Books'],
              subject: ['Science fiction'],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(reply({ description: 'Desert planet.' }))
      .mockResolvedValueOnce(
        reply({ publishers: ['Ace'], publish_date: '1990', series: ['Dune (1)'] }),
      );
    await expect(
      openLibrary.details({
        isbn: ISBN,
        title: 'Dune',
        author: 'Frank Herbert',
      }),
    ).resolves.toEqual({
      publisher: 'Chilton Books',
      published: '1965',
      subjects: ['Science fiction'],
      description: 'Desert planet.',
      series: { name: 'Dune', number: '1' },
      edition: { ...NO_FACTS, publisher: 'Ace', year: '1990' },
      coverId: null,
      workId: 'OL893415W',
    });
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      `https://openlibrary.org/search.json?isbn=${ISBN}&fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position&limit=1`,
      'https://openlibrary.org/works/OL893415W.json',
      `https://openlibrary.org/isbn/${ISBN}.json`,
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.credentials).toBe('omit');
      expect(Object.keys(init.headers)).toEqual(['Accept', 'User-Agent']);
      // A contact gets Stoddle Open Library's higher limit (2026-12-16).
      expect(init.headers['User-Agent']).toMatch(
        /^Stoddle\/\d+\.\d+\.\d+ \(https:\/\/github\.com\/tanay-o\/Stoddle; report@getdankat\.com\)$/,
      );
    }
  });

  test('details: a translation’s original title is the work’s, when its edition doesn’t say (2026-12-30)', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({ docs: [{ title: 'Livro do Desassossego' }] }),
      )
      .mockResolvedValueOnce(
        reply({ contributions: ['Richard Zenith (Translator)'] }),
      );
    const found = await openLibrary.details({
      isbn: ISBN,
      title: 'The Book of Disquiet',
      author: 'Fernando Pessoa',
    });
    expect(found?.edition).toMatchObject({
      translator: 'Richard Zenith',
      originalTitle: 'Livro do Desassossego',
    });
  });

  test('details: an edition that can’t be had is left to ask again; one not known is not (2026-12-30)', async () => {
    const ask = () =>
      openLibrary.details({ isbn: ISBN, title: 'Dune', author: '' });
    fetchMock
      .mockResolvedValueOnce(reply({ docs: [{ title: 'Dune' }] }))
      .mockRejectedValueOnce(new Error('slow'));
    expect((await ask())?.edition).toBeUndefined();
    fetchMock
      .mockResolvedValueOnce(reply({ docs: [{ title: 'Dune' }] }))
      .mockResolvedValueOnce({ ...reply({}, { ok: false }), status: 404 });
    expect((await ask())?.edition).toEqual(NO_FACTS);
  });

  test('search: when nothing matches title and author, it searches the title alone and says so', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({
          docs: [{ title: 'Some Other Book', author_name: ['Someone'] }],
        }),
      )
      .mockResolvedValueOnce(
        reply({
          docs: [
            { title: 'Piranesi', author_name: ['Susanna Clarke'], cover_i: 9 },
          ],
        }),
      );
    const found = await openLibrary.search('Piranesi', 'S. Clark');
    expect(found).toEqual([
      expect.objectContaining({
        title: 'Piranesi',
        author: 'Susanna Clarke',
        titleOnly: true,
      }),
    ]);
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      openLibrarySearchUrl('Piranesi', 'S. Clark'),
      openLibrarySearchUrl('Piranesi', ''),
    ]);
  });

  test('API requests leave at least 400 ms apart; cover images do not wait', async () => {
    setLookupPace(400);
    jest.useFakeTimers();
    try {
      const at: number[] = [];
      fetchMock.mockImplementation(async (url: string) => {
        at.push(Date.now());
        return url.includes('covers.openlibrary.org')
          ? reply('data:image/jpeg;base64,AA', { type: 'image/jpeg' })
          : reply({ docs: [] });
      });
      const first = openLibrary.search('Piranesi', 'Susanna Clarke');
      const second = openLibrary.search('Dune', 'Frank Herbert');
      const cover = openLibrary.cover(9);
      await jest.advanceTimersByTimeAsync(2_000);
      await Promise.all([first, second, cover]);
      const api = fetchMock.mock.calls
        .map((call, i) => ({ url: call[0] as string, at: at[i] }))
        .filter(call => !call.url.includes('covers.openlibrary.org'));
      for (let i = 1; i < api.length; i++)
        expect(api[i].at - api[i - 1].at).toBeGreaterThanOrEqual(400);
      const coverCall = fetchMock.mock.calls.findIndex(call =>
        String(call[0]).includes('covers.openlibrary.org'),
      );
      expect(at[coverCall]).toBeLessThan(at[0] + 400);
    } finally {
      jest.useRealTimers();
      setLookupPace(0);
    }
  });

  const busy = (retryAfter: string | null = null, status = 429) => ({
    ok: false,
    status,
    url: '',
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'retry-after' ? retryAfter : 'application/json',
    },
    json: async () => ({}),
    blob: async () => ({ size: 0, body: '' }),
  });

  test('busy: waits as Open Library asks, tries again, then slows to 1 a second', async () => {
    jest.useFakeTimers();
    const waiting: boolean[] = [];
    const stop = watchLookupWait(w => waiting.push(w));
    try {
      const at: number[] = [];
      fetchMock.mockImplementation(async () => {
        at.push(Date.now());
        return at.length === 1 ? busy('2') : reply({ docs: [] });
      });
      const first = openLibrary.search('Piranesi', 'Susanna Clarke');
      await jest.advanceTimersByTimeAsync(5_000);
      await expect(first).resolves.toEqual([]);
      expect(at[1] - at[0]).toBeGreaterThanOrEqual(2_000);
      expect(waiting).toEqual([true, false]);
      const second = openLibrary.search('Dune', 'Frank Herbert');
      await jest.advanceTimersByTimeAsync(5_000);
      await second;
      for (let i = 2; i < at.length; i++)
        expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(1_000);
    } finally {
      stop();
      jest.useRealTimers();
      setLookupPace(0);
    }
  });

  test('busy: gives up as busy after three more tries, or at once on a long wait', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockResolvedValue(busy(null, 503));
      const tried = openLibrary.search('Piranesi', 'Susanna Clarke');
      const settled = tried.catch((error: unknown) => error);
      await jest.advanceTimersByTimeAsync(5_000 + 15_000 + 45_000 + 5_000);
      expect(await settled).toMatchObject({ kind: 'busy' });
      expect(fetchMock).toHaveBeenCalledTimes(4);

      fetchMock.mockReset();
      fetchMock.mockResolvedValue(busy('3600'));
      const long = openLibrary.search('Dune', 'Frank Herbert');
      const done = long.catch((error: unknown) => error);
      await jest.advanceTimersByTimeAsync(2_000);
      expect(await done).toMatchObject({ kind: 'busy' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      setLookupPace(0);
    }
  });

  describe('Search (F25)', () => {
    const doc = {
      key: '/works/OL893414W',
      title: 'Dune (work)',
      author_name: ['Frank Herbert'],
      number_of_pages_median: 604,
      cover_i: 5,
      first_publish_year: 1965,
    };
    const byUrl = (works: unknown, books: unknown) =>
      fetchMock.mockImplementation(async (url: string) =>
        url.includes('search.json') ? works : books,
      );

    test('words are one request a page', async () => {
      fetchMock.mockResolvedValueOnce(reply({ numFound: 12, docs: [doc] }));
      const page = await openLibrary.searchPage('dune', 3);
      expect(page.total).toBe(12);
      expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
        openLibraryFindUrl('dune', 3),
      ]);
    });

    test('words too vague to look for find nothing; an error is an error', async () => {
      fetchMock.mockResolvedValueOnce(refused(422));
      expect(await openLibrary.searchPage('the', 1)).toEqual({
        hits: [],
        total: 0,
      });
      fetchMock.mockResolvedValueOnce(refused(500));
      await expect(openLibrary.searchPage('dune', 1)).rejects.toMatchObject({
        kind: 'server',
      });
    });

    test("an ISBN gives its edition's title, pages and cover, and the work's ID and year", async () => {
      byUrl(reply({ numFound: 1, docs: [doc] }), reply(answer(COVER)));
      const { hits, total } = await openLibrary.searchPage(
        '978-0-441-17271-9',
        1,
      );
      expect(total).toBe(1);
      expect(hits).toEqual([
        {
          title: 'Dune',
          author: 'Frank Herbert',
          totalPages: 896,
          coverId: 15110282,
          workId: 'OL893414W',
          year: '1965',
          isbn: ISBN,
        },
      ]);
    });

    test('an ISBN only one of the two answers know is still found', async () => {
      byUrl(reply({ numFound: 1, docs: [doc] }), refused(500));
      expect((await openLibrary.searchPage(ISBN, 1)).hits[0]).toMatchObject({
        title: 'Dune (work)',
        totalPages: 604,
      });
      byUrl(reply({ numFound: 0, docs: [] }), refused(500));
      await expect(openLibrary.searchPage(ISBN, 1)).rejects.toMatchObject({
        kind: 'server',
      });
      byUrl(reply({ numFound: 0, docs: [] }), reply({}));
      expect((await openLibrary.searchPage(ISBN, 1)).hits).toEqual([]);
    });

    test('a description is one request by the work ID', async () => {
      fetchMock.mockResolvedValueOnce(reply({ description: 'Sand.' }));
      expect(await openLibrary.description('OL893414W')).toBe('Sand.');
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://openlibrary.org/works/OL893414W.json',
      );
      expect(await openLibrary.description('nonsense')).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  test('search: a match on title and author asks nothing more', async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ docs: [{ title: 'Piranesi', author_name: ['Susanna Clarke'] }] }),
    );
    const found = await openLibrary.search('Piranesi', 'Susanna Clarke');
    expect(found[0]?.titleOnly).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('details: with no hit by title and author, the title alone', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ docs: [] }))
      .mockResolvedValueOnce(
        reply({
          docs: [
            {
              key: '/works/OL1W',
              title: 'Piranesi',
              author_name: ['Susanna Clarke'],
              publisher: ['Bloomsbury'],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(reply({}));
    const details = await openLibrary.details({
      isbn: null,
      title: 'Piranesi',
      author: 'S. Clark',
    });
    expect(details?.publisher).toBe('Bloomsbury');
    expect(fetchMock.mock.calls[1][0]).toBe(
      openLibraryDetailsUrl({ isbn: null, title: 'Piranesi', author: '' }),
    );
  });

  describe('little-known books (2026-12-30)', () => {
    /** Answers each search by what its URL holds, and nothing for the rest. */
    const answers = (known: Record<string, object[]>) =>
      fetchMock.mockImplementation(async (url: string) => {
        const asked = decodeURIComponent(url);
        const key = Object.keys(known).find(k => asked.includes(k));
        return reply({ docs: key ? known[key] : [] });
      });
    const asked = () =>
      fetchMock.mock.calls.map(call =>
        decodeURIComponent(String(call[0])).replace(/^.*\?|&?fields=.*$/g, ''),
      );

    test('search: all the words together find what the title search misses', async () => {
      answers({
        'title=The Book of Disquiet&fields': [{ title: 'A Caveat for Parsons' }],
        'q=The Book of Disquiet Fernando Pessoa': [
          { title: 'The Book of Disquiet', author_name: ['Fernando Pessoa'] },
        ],
      });
      const found = await openLibrary.search(
        'The Book of Disquiet',
        'Fernando Pessoa',
      );
      expect(found).toEqual([
        expect.objectContaining({ title: 'The Book of Disquiet' }),
      ]);
      expect(found[0]?.titleOnly).toBeUndefined();
      expect(asked()).toEqual([
        'title=The Book of Disquiet&author=Fernando Pessoa',
        'title=The Book of Disquiet',
        'q=The Book of Disquiet Fernando Pessoa',
      ]);
    });

    test('search: a title in Devanagari finds the book filed in Latin letters', async () => {
      answers({
        'q=syamaci ai sane guruji': [
          { title: 'Syāmacī āī', author_name: ['Sane Guruji'], cover_i: 4 },
        ],
      });
      const found = await openLibrary.search('श्यामची आई', 'साने गुरुजी');
      expect(found[0]).toMatchObject({ title: 'श्यामची आई', coverId: 4 });
      expect(asked()).toHaveLength(2);
    });

    test('an Indian book scanned by its ISBN is shown in its own script', async () => {
      const calls: string[] = [];
      fetchMock.mockImplementation(async (url: string) => {
        calls.push(url);
        return url.includes('jscmd=details')
          ? reply({
              [`ISBN:${ISBN}`]: {
                details: { languages: [{ key: '/languages/hin' }] },
              },
            })
          : reply({
              [`ISBN:${ISBN}`]: {
                title: 'Godāna',
                authors: [{ name: 'Premacanda' }],
              },
            });
      });
      expect(await openLibrary.find(ISBN)).toMatchObject({ title: 'गोदान' });
      expect((await openLibrary.findMany([ISBN]))[ISBN]).toMatchObject({
        title: 'गोदान',
      });
      expect(calls).toHaveLength(4);
    });

    test('its language not answering leaves the title as it was', async () => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url.includes('jscmd=details')) throw new Error('down');
        return reply({ [`ISBN:${ISBN}`]: { title: 'Godāna' } });
      });
      expect(await openLibrary.find(ISBN)).toMatchObject({ title: 'Godāna' });
    });

    test('Search shows it in its own script too, with no request more', async () => {
      fetchMock.mockResolvedValue(
        reply({
          numFound: 1,
          docs: [{ key: '/works/OL1W', title: 'Godāna', language: ['hin'] }],
        }),
      );
      const page = await openLibrary.searchPage('godan', 1);
      expect(page.hits[0]?.title).toBe('गोदान');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    test('search: with no match, what title and author found stays on offer', async () => {
      answers({
        'title=Dune&author=Herbert': [
          { title: 'Dune Messiah', author_name: ['Frank Herbert'] },
        ],
        'q=Dune Herbert': [{ title: 'Something else' }],
      });
      const found = await openLibrary.search('Dune', 'Herbert');
      expect(found.map(f => f.title)).toEqual(['Dune Messiah']);
      expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(4);
    });

    test('search: a journal is found by who publishes it, given as its author', async () => {
      answers({
        'title=Himalayan Journal&fields': [
          { title: 'Himalayan Journals', author_name: ['J. D. Hooker'] },
          { title: 'Himalayan Journal', publisher: ['Himalayan Club'] },
        ],
      });
      const found = await openLibrary.search(
        'Himalayan Journal',
        'Himalayan Club',
      );
      expect(found[0]).toMatchObject({
        title: 'Himalayan Journal',
        publishers: ['Himalayan Club'],
      });
      expect(found[0]?.titleOnly).toBeUndefined();
    });

    test('details: never those of a book with another title', async () => {
      answers({ 'title=The Book of Disquiet': [
        { key: '/works/OL9W', title: 'A Caveat for Parsons', cover_i: 9 },
      ] });
      await expect(
        openLibrary.details({
          isbn: null,
          title: 'The Book of Disquiet',
          author: '',
        }),
      ).resolves.toBeNull();
    });

    test("details: an ISBN Open Library doesn't know is looked for by title and author", async () => {
      answers({
        'title=Dune&author=Frank Herbert': [
          {
            key: '/works/OL893415W',
            title: 'Dune',
            author_name: ['Frank Herbert'],
            publisher: ['Ace'],
          },
        ],
      });
      const details = await openLibrary.details({
        isbn: ISBN,
        title: 'Dune',
        author: 'Frank Herbert',
      });
      expect(details?.workId).toBe('OL893415W');
    });

    test('details: with an ISBN, a same title by someone else is not taken', async () => {
      answers({
        'title=Dune': [
          { key: '/works/OL5W', title: 'Dune', author_name: ['Someone Else'] },
        ],
      });
      await expect(
        openLibrary.details({
          isbn: ISBN,
          title: 'Dune',
          author: 'Frank Herbert',
        }),
      ).resolves.toBeNull();
    });

    test('in the background, a book nobody knows takes three searches', async () => {
      answers({});
      await openLibrary.coverFor(
        { isbn: null, title: 'Ka: Stories', author: 'Calasso' },
        { background: true },
      );
      // The work's two, then the last one, by title alone: none is made twice.
      expect(asked()).toEqual([
        'title=Ka: Stories&author=Calasso',
        'q=Ka Calasso',
        'title=Ka: Stories',
      ]);
    });
  });

  test('details: a missing description still gives the rest', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({
          docs: [
            { key: '/works/OL1W', title: 'X', first_publish_year: 2001 },
          ],
        }),
      )
      .mockRejectedValueOnce(new Error('offline'));
    await expect(
      openLibrary.details({ isbn: null, title: 'X', author: '' }),
    ).resolves.toEqual({
      publisher: null,
      published: '2001',
      subjects: [],
      description: null,
      series: null,
      coverId: null,
      workId: 'OL1W',
    });
  });

  test('details and editions by the book\'s own Open Library ID: no ISBN or title search (2026-12-16)', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({ docs: [{ key: '/works/OL45804W', first_publish_year: 1937 }] }),
      )
      .mockResolvedValueOnce(reply({ description: 'There and back.' }))
      .mockResolvedValueOnce(reply({}));
    const book = { isbn: ISBN, title: 'Wrong', author: '', olWork: 'OL45804W' };
    await expect(openLibrary.details(book)).resolves.toMatchObject({
      published: '1937',
      workId: 'OL45804W',
    });
    fetchMock.mockResolvedValueOnce(
      reply({ entries: [{ key: '/books/OL1M', covers: [9] }] }),
    );
    await openLibrary.editions(book);
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'https://openlibrary.org/search.json?q=key%3A%2Fworks%2FOL45804W&fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position&limit=1',
      'https://openlibrary.org/works/OL45804W.json',
      `https://openlibrary.org/isbn/${ISBN}.json`,
      'https://openlibrary.org/works/OL45804W/editions.json?limit=1000',
    ]);
  });

  test('an ID Open Library doesn\'t know falls back to the ISBN', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ docs: [] }))
      .mockResolvedValueOnce(reply({ docs: [{ key: '/works/OL893415W' }] }))
      .mockResolvedValueOnce(reply({}));
    await expect(
      openLibrary.details({ isbn: ISBN, title: 'Dune', author: '', olWork: 'OL1W' }),
    ).resolves.toMatchObject({ workId: 'OL893415W' });
    expect(fetchMock.mock.calls[1]![0]).toContain(`isbn=${ISBN}`);
  });

  test('coverFor: by ISBN from the covers server first, even while the API server refuses', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith('https://covers.openlibrary.org/b/isbn/'))
        return reply('data:image/jpeg;base64,/9j/ISBN', {
          type: 'image/jpeg',
        });
      throw new TypeError('Network request failed');
    });
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).resolves.toBe('data:image/jpeg;base64,/9j/ISBN');
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      `https://covers.openlibrary.org/b/isbn/${ISBN}-M.jpg?default=false`,
    ]);
  });

  test('coverByIsbn: null when the covers server has none; a server that is down throws (2026-12-16)', async () => {
    fetchMock.mockResolvedValueOnce(refused(404));
    await expect(openLibrary.coverByIsbn(ISBN)).resolves.toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(openLibrary.coverByIsbn(ISBN)).rejects.toMatchObject({
      kind: 'network',
    });
    fetchMock.mockResolvedValueOnce(reply('', { ok: false }));
    await expect(openLibrary.coverByIsbn(ISBN)).rejects.toMatchObject({
      kind: 'server',
    });
    await expect(openLibrary.coverByIsbn('nope')).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test('a cover whose redirect ends on archive.org itself is kept', async () => {
    fetchMock.mockResolvedValueOnce(
      reply('data:image/jpeg;base64,/9j/IA', {
        type: 'image/jpeg',
        url: 'https://archive.org/download/m_covers_0008/x.zip/0008231856-M.jpg',
      }),
    );
    await expect(openLibrary.cover(8231856)).resolves.toBe(
      'data:image/jpeg;base64,/9j/IA',
    );
  });

  test("Android's untyped blob still gives a JPEG cover, typed by the answer's content type", async () => {
    fetchMock.mockResolvedValueOnce(
      reply('data:application/octet-stream;base64,/9j/AND', {
        type: 'image/jpeg',
      }),
    );
    await expect(openLibrary.cover(41)).resolves.toBe(
      'data:image/jpeg;base64,/9j/AND',
    );
  });

  test("Android's untyped blob still gives a PNG cover", async () => {
    fetchMock.mockResolvedValueOnce(
      reply('data:application/octet-stream;base64,iVBORw0KGgo', {
        type: 'image/png',
      }),
    );
    await expect(openLibrary.cover(42)).resolves.toBe(
      'data:image/png;base64,iVBORw0KGgo',
    );
  });

  test('a cover the reader could not turn into base64 is a failure, not a cover', async () => {
    fetchMock.mockResolvedValue(
      reply('data:image/jpeg,notbase64', { type: 'image/jpeg' }),
    );
    await expect(openLibrary.cover(43)).rejects.toMatchObject({
      kind: 'server',
      message: 'An unreadable cover',
    });
  });

  test("coverFor: with no ISBN cover, the work's cover by its id, after the same search the details make", async () => {
    fetchMock
      .mockResolvedValueOnce(reply('', { ok: false }))
      .mockResolvedValueOnce(
        reply({ docs: [{ key: '/works/OL893415W', cover_i: 777 }] }),
      )
      .mockResolvedValueOnce(
        reply('data:image/jpeg;base64,/9j/WORK', { type: 'image/jpeg' }),
      );
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).resolves.toBe('data:image/jpeg;base64,/9j/WORK');
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      `https://covers.openlibrary.org/b/isbn/${ISBN}-M.jpg?default=false`,
      `https://openlibrary.org/search.json?isbn=${ISBN}&fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position&limit=1`,
      'https://covers.openlibrary.org/b/id/777-M.jpg',
    ]);
  });

  test('coverFor: without a work cover, the first edition cover, after one search only', async () => {
    const hit = reply({ docs: [{ key: '/works/OL893415W' }] });
    fetchMock
      .mockResolvedValueOnce(hit)
      .mockResolvedValueOnce(
        reply({
          entries: [
            { key: '/books/OL1M', covers: [555], publish_date: '1990' },
          ],
        }),
      )
      .mockResolvedValueOnce(
        reply('data:image/jpeg;base64,/9j/ED', { type: 'image/jpeg' }),
      );
    await expect(
      openLibrary.coverFor({ isbn: null, title: 'Dune', author: 'Herbert' }),
    ).resolves.toBe('data:image/jpeg;base64,/9j/ED');
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      openLibraryDetailsUrl({ isbn: null, title: 'Dune', author: 'Herbert' }),
      openLibraryEditionsUrl('/works/OL893415W'),
      'https://covers.openlibrary.org/b/id/555-M.jpg',
    ]);
  });

  const isbnCoverUrl = `https://covers.openlibrary.org/b/isbn/${ISBN}-M.jpg?default=false`;

  test('coverFor: a reached ISBN covers limit still tries the search, and finds the cover there', async () => {
    fetchMock
      .mockResolvedValueOnce(refused(403))
      .mockResolvedValueOnce(reply({ docs: [{ key: '/works/OL1W', cover_i: 777 }] }))
      .mockResolvedValueOnce(
        reply('data:image/jpeg;base64,/9j/WORK', { type: 'image/jpeg' }),
      );
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).resolves.toBe('data:image/jpeg;base64,/9j/WORK');
  });

  test('coverFor: a reached ISBN covers limit with no other cover says so, not "not found"', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === isbnCoverUrl ? refused(429) : reply({ docs: [] }),
    );
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).rejects.toMatchObject({ kind: 'busy', busy: 'isbnLimit' });
    // For a while after, covers by ISBN are left alone, and still say so.
    fetchMock.mockClear();
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).rejects.toMatchObject({ busy: 'isbnLimit' });
    expect(fetchMock.mock.calls.map(call => call[0])).not.toContain(
      isbnCoverUrl,
    );
  });

  test('coverFor: a 404 from the covers server is no cover, not a limit', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === isbnCoverUrl ? refused(404) : reply({ docs: [] }),
    );
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).resolves.toBeNull();
  });

  test('a 429 from the API names the request limit; a 503 says busy', async () => {
    fetchMock.mockResolvedValue(busy('3600', 429));
    await expect(openLibrary.find(ISBN)).rejects.toMatchObject({
      kind: 'busy',
      busy: 'limit',
    });
    fetchMock.mockResolvedValue(busy('3600', 503));
    await expect(openLibrary.find(ISBN)).rejects.toMatchObject({
      kind: 'busy',
      busy: 'busy',
    });
    setLookupPace(0);
  });

  test('findMany: 20 ISBNs to a request, by the ISBN as given', async () => {
    const isbns = Array.from(
      { length: 45 },
      (_, i) => `978000000${String(i).padStart(4, '0')}`,
    );
    fetchMock.mockImplementation(async () =>
      reply({ [`ISBN:${isbns[44]}`]: { title: 'Last' } }),
    );
    const found = await openLibrary.findMany(isbns);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(found[isbns[44]]).toMatchObject({ title: 'Last' });
    expect(Object.keys(found)).toEqual([isbns[44]]);
  });

  test("background lookups go 1 a second, and the reader's go first", async () => {
    setLookupPace(400, 1000);
    jest.useFakeTimers();
    try {
      const sent: { url: string; at: number }[] = [];
      fetchMock.mockImplementation(async (url: string) => {
        sent.push({ url, at: Date.now() });
        return reply({ docs: [] });
      });
      const sweep = [1, 2, 3].map(n =>
        openLibrary.coverFor(
          { isbn: null, title: `Sweep ${n}`, author: '' },
          { background: true },
        ),
      );
      await jest.advanceTimersByTimeAsync(10);
      const mine = openLibrary.search('Mine', '');
      await jest.advanceTimersByTimeAsync(10_000);
      await Promise.all([...sweep, mine]);
      const titles = sent.map(s => decodeURIComponent(s.url).match(/title=([^&]+)/)?.[1]);
      // The first sweep request had already left; the reader's goes next.
      expect(titles.indexOf('Mine')).toBe(1);
      const background = sent.filter(s => !s.url.includes('Mine'));
      for (let i = 1; i < background.length; i++)
        expect(background[i].at - background[i - 1].at).toBeGreaterThanOrEqual(400);
      const sweepOnly = sent.filter((s, i) => i > 1);
      for (let i = 1; i < sweepOnly.length; i++)
        expect(sweepOnly[i].at - sweepOnly[i - 1].at).toBeGreaterThanOrEqual(1000);
    } finally {
      jest.useRealTimers();
      setLookupPace(0);
    }
  });

  test('coverFor: null when Open Library has no cover, and throws when unreachable', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith('https://covers.') ? refused(404) : reply({ docs: [] }),
    );
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).resolves.toBeNull();
    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(
      openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
    ).rejects.toBeTruthy();
  });

  test('asks for the ISBN, then the cover by its id, and nothing else', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(answer(COVER)))
      .mockResolvedValueOnce(
        reply('data:image/jpeg;base64,/9j/AAAA', { type: 'image/jpeg' }),
      );
    const found = await openLibrary.find(ISBN);
    expect(found).toEqual({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 896,
      coverId: 15110282,
      cover: 'data:image/jpeg;base64,/9j/AAAA',
    });
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      `https://openlibrary.org/api/books?bibkeys=ISBN:${ISBN}&format=json&jscmd=data`,
      'https://covers.openlibrary.org/b/id/15110282-M.jpg',
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.credentials).toBe('omit');
      expect(Object.keys(init.headers)).toEqual(['Accept', 'User-Agent']);
    }
  });

  test('a book without a cover makes one request', async () => {
    fetchMock.mockResolvedValueOnce(reply(answer()));
    expect((await openLibrary.find(ISBN))?.cover).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('a cover that fails, is too big, is not an image or ends up elsewhere is left out', async () => {
    const tries = [
      () => Promise.reject(new Error('offline')),
      () => Promise.resolve(reply('', { ok: false, type: 'image/jpeg' })),
      () => Promise.resolve(reply('<html>', { type: 'text/html' })),
      () =>
        Promise.resolve(
          reply('data:image/jpeg;base64,AA', {
            type: 'image/jpeg',
            size: 400_000,
          }),
        ),
      () =>
        Promise.resolve(
          reply('data:image/jpeg;base64,AA', {
            type: 'image/jpeg',
            url: 'https://example.com/x.jpg',
          }),
        ),
    ];
    for (const coverReply of tries) {
      fetchMock
        .mockResolvedValueOnce(reply(answer(COVER)))
        .mockImplementationOnce(coverReply);
      const found = await openLibrary.find(ISBN);
      expect(found?.title).toBe('Dune');
      expect(found?.cover).toBeNull();
    }
  });

  test('a cover the Internet Archive serves after a redirect is kept', async () => {
    fetchMock.mockResolvedValueOnce(reply(answer(COVER))).mockResolvedValueOnce(
      reply('data:image/jpeg;base64,/9j/BB', {
        type: 'image/jpeg',
        url: 'https://ia800703.us.archive.org/view_archive.php?file=0008231856-M.jpg',
      }),
    );
    expect((await openLibrary.find(ISBN))?.cover).toBe(
      'data:image/jpeg;base64,/9j/BB',
    );
  });

  test('Open Library being unreachable is an error, as before', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(openLibrary.find(ISBN)).rejects.toThrow('offline');
    fetchMock.mockResolvedValueOnce(reply({}, { ok: false }));
    await expect(openLibrary.find(ISBN)).rejects.toThrow(
      'Open Library answered 500',
    );
  });

  test('a failure says why: no network, too slow, or Open Library itself', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(openLibrary.find(ISBN)).rejects.toMatchObject({
      kind: 'network',
    });
    fetchMock.mockRejectedValueOnce(
      Object.assign(new Error('Aborted'), { name: 'AbortError' }),
    );
    await expect(openLibrary.find(ISBN)).rejects.toMatchObject({
      kind: 'timeout',
    });
    fetchMock.mockResolvedValueOnce(reply({}, { ok: false }));
    await expect(openLibrary.find(ISBN)).rejects.toMatchObject({
      kind: 'server',
    });
  });

  describe('covers take their time, and a failure is never "no cover" (2026-12-16)', () => {
    const jpeg = (body: string) => reply(body, { type: 'image/jpeg' });
    const placeholder = () => reply('GIF89a', { type: 'image/gif', size: 43 });
    const aborted = () =>
      Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    const coverUrl = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`;
    const editions = (ids: number[]) =>
      reply({
        entries: ids.map(id => ({ key: `/books/OL${id}M`, covers: [id] })),
      });

    test('a cover that times out throws as too slow; the book is not "not found"', async () => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url.startsWith('https://covers.openlibrary.org/b/isbn/'))
          return refused(404);
        if (url === coverUrl(777)) return aborted();
        if (url.includes('/editions.json')) return editions([]);
        return reply({ docs: [{ key: '/works/OL1W', cover_i: 777 }] });
      });
      await expect(
        openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
      ).rejects.toMatchObject({ kind: 'timeout' });
    });

    test('every edition is tried, past the first three, until one downloads', async () => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url === coverUrl(5)) return jpeg('data:image/jpeg;base64,/9j/FIVE');
        if (url.startsWith('https://covers.')) return placeholder();
        if (url.includes('/editions.json')) return editions([1, 2, 3, 4, 5]);
        return reply({ docs: [{ key: '/works/OL1W' }] });
      });
      await expect(
        openLibrary.coverFor({ isbn: null, title: 'Dune', author: 'Herbert' }),
      ).resolves.toBe('data:image/jpeg;base64,/9j/FIVE');
    });

    test('a failed cover is asked for again before it counts as failed', async () => {
      setLookupPace(0, 0, [0, 0]);
      fetchMock
        .mockRejectedValueOnce(new TypeError('Network request failed'))
        .mockResolvedValueOnce(reply('', { ok: false }))
        .mockResolvedValueOnce(jpeg('data:image/jpeg;base64,/9j/THIRD'));
      await expect(openLibrary.cover(42)).resolves.toBe(
        'data:image/jpeg;base64,/9j/THIRD',
      );
      expect(fetchMock).toHaveBeenCalledTimes(3);
      setLookupPace(0);
    });

    test('a limit is not asked for again at once', async () => {
      setLookupPace(0, 0, [0, 0]);
      fetchMock.mockResolvedValue(refused(429));
      await expect(openLibrary.cover(42)).rejects.toMatchObject({ kind: 'busy' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      setLookupPace(0);
    });

    test('two covers that fail end the lookup, to be tried again later', async () => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url.startsWith('https://covers.openlibrary.org/b/isbn/'))
          return refused(404);
        if (url.startsWith('https://covers.')) return reply('', { ok: false });
        if (url.includes('/editions.json')) return editions([1, 2, 3, 4]);
        return reply({ docs: [{ key: '/works/OL1W', cover_i: 9 }] });
      });
      await expect(
        openLibrary.coverFor({ isbn: ISBN, title: 'Dune', author: '' }),
      ).rejects.toMatchObject({ kind: 'server' });
      const covers = fetchMock.mock.calls
        .map(call => call[0] as string)
        .filter(url => url.startsWith('https://covers.openlibrary.org/b/id/'));
      expect(covers).toEqual([coverUrl(9), coverUrl(1)]);
    });

    test('last, a book of the same title by another author: a binding is the last option', async () => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url === coverUrl(31)) return jpeg('data:image/jpeg;base64,/9j/LOOSE');
        if (url.startsWith('https://covers.')) return refused(404);
        const query = decodeURIComponent(url);
        if (query.includes('title=Dune') && !query.includes('author='))
          return reply({ docs: [{ title: 'Dune', author_name: ['Someone Else'], cover_i: 31 }] });
        return reply({ docs: [] });
      });
      await expect(
        openLibrary.coverFor({ isbn: null, title: 'Dune', author: 'Herbert' }),
      ).resolves.toBe('data:image/jpeg;base64,/9j/LOOSE');
    });

    test("an ISBN-only import's placeholder title is never searched for", async () => {
      fetchMock.mockImplementation(async (url: string) =>
        url.startsWith('https://covers.') ? refused(404) : reply({ docs: [] }),
      );
      await expect(
        openLibrary.coverFor({ isbn: ISBN, title: `ISBN ${ISBN}`, author: '' }),
      ).resolves.toBeNull();
      expect(
        fetchMock.mock.calls.some(call => String(call[0]).includes('title=ISBN')),
      ).toBe(false);
    });
  });
});
