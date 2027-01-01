// SPDX-License-Identifier: AGPL-3.0-or-later
/** The libraries after Open Library (2026-12-30): who is asked, when, and what goes with it. */
import { openLibrary, setLookupPace } from '../../src/data/bookLookup';
import {
  libraryCover,
  searchLibraries,
  setLibraryPace,
  setOtherLibraries,
} from '../../src/data/otherLibraries';

const GERMAN = '9783407800558';
const HASH = '2de70f6aabc574fff92b816b7388b2307bd187b8';
const JPEG = '/9j/4AAQ';
const DNB = `<records><dc><title>Janosch erzählt Grimms Märchen / von Janosch</title>
<creator>Janosch [Verfasser]</creator><publisher>Weinheim : Beltz</publisher><date>1986</date>
<format>297 S.</format><language>ger</language></dc></records>`;
const EDITION = {
  entities: {
    'inv:70670fdfdb0d470434b4ec6cc640719a': {
      claims: { 'wdt:P1476': ['Momo'], 'wdt:P629': ['wd:Q1'] },
      image: { url: `/img/entities/${HASH}` },
    },
    'wd:Q1': { labels: { en: 'Momo' }, claims: { 'wdt:P50': ['wd:Q2'] } },
    'wd:Q2': { labels: { en: 'Michael Ende' } },
  },
  redirects: { [`isbn:${GERMAN}`]: 'inv:70670fdfdb0d470434b4ec6cc640719a' },
};

type Answer = string | object | Error | { status: number };
/** What each host answers, by a part of its address. */
let answers: [RegExp, Answer][] = [];
const asked: string[] = [];
const headers: Record<string, string>[] = [];
const realFetch = globalThis.fetch;
const realReader = (globalThis as any).FileReader;

beforeEach(() => {
  asked.length = 0;
  headers.length = 0;
  answers = [];
  setLookupPace(0);
  setLibraryPace(0);
  setOtherLibraries(() => true);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  globalThis.fetch = jest.fn(async (url: string, init: any) => {
    asked.push(url);
    headers.push(init.headers);
    const answer = answers.find(([is]) => is.test(url))?.[1] ?? {};
    if (answer instanceof Error) throw answer;
    const status = (answer as { status?: number }).status ?? 200;
    const text = typeof answer === 'string' ? answer : JSON.stringify(answer);
    return {
      ok: status < 400,
      status,
      url,
      headers: { get: () => 'image/webp' },
      json: async () => answer,
      text: async () => text,
      blob: async () => ({ size: text.length, body: text }),
    };
  }) as never;
  (globalThis as any).FileReader = class {
    result = '';
    onload = () => {};
    readAsDataURL(blob: { body: string }) {
      this.result = `data:application/octet-stream;base64,${blob.body}`;
      this.onload();
    }
  };
});
afterEach(() => {
  setOtherLibraries(() => false);
  jest.restoreAllMocks();
});
afterAll(() => {
  globalThis.fetch = realFetch;
  (globalThis as any).FileReader = realReader;
});

const hosts = () => asked.map(url => new URL(url).host);

test('a book Open Library doesn’t know is asked for at Inventaire, then at its own country’s library', async () => {
  answers = [[/dnb\.de/, DNB]];
  await expect(openLibrary.find(GERMAN)).resolves.toMatchObject({
    title: 'Janosch erzählt Grimms Märchen',
    totalPages: 297,
    source: 'dnb',
    cover: null,
  });
  expect(hosts()).toEqual([
    'openlibrary.org',
    'inventaire.io',
    'services.dnb.de',
  ]);
  for (const one of headers)
    expect(Object.keys(one)).toEqual(['Accept', 'User-Agent']);
  // Its details, looked up next, use the same answer.
  asked.length = 0;
  await expect(
    openLibrary.details({ isbn: GERMAN, title: 'x', author: '' }),
  ).resolves.toMatchObject({ edition: { source: 'dnb', publisher: 'Beltz' } });
  expect(new Set(hosts())).toEqual(new Set(['openlibrary.org']));
});

test('nothing goes to them before the reader was told, or with lookups off', async () => {
  setOtherLibraries(() => false);
  await expect(openLibrary.find(GERMAN)).resolves.toBeNull();
  await expect(openLibrary.findMany([GERMAN])).resolves.toEqual({});
  await openLibrary.search('Momo', 'Michael Ende');
  await openLibrary.searchElsewhere('Momo');
  await openLibrary.coverFor({ isbn: GERMAN, title: 'Momo', author: '' });
  expect(new Set(hosts())).toEqual(
    new Set(['openlibrary.org', 'covers.openlibrary.org']),
  );
});

test('nor when Open Library is down: it may know the book', async () => {
  answers = [[/openlibrary/, new TypeError('Network request failed')]];
  await expect(openLibrary.find(GERMAN)).rejects.toMatchObject({
    kind: 'network',
  });
  expect(hosts()).toEqual(['openlibrary.org']);
});

test('a cover comes from Inventaire only when Open Library has none', async () => {
  answers = [
    [/covers\.openlibrary/, { status: 404 }],
    [/img\/entities/, JPEG],
    [/by-uris/, EDITION],
  ];
  const book = { isbn: GERMAN, title: 'Momo', author: 'Michael Ende' };
  // Its bytes say JPEG, whatever it calls them.
  await expect(openLibrary.coverFor(book)).resolves.toBe(
    `data:image/jpeg;base64,${JPEG}`,
  );
  // One that couldn't be downloaded is Open Library's to give later.
  answers[0] = [/covers\.openlibrary/, { status: 500 }];
  asked.length = 0;
  await expect(openLibrary.coverFor(book)).rejects.toMatchObject({
    kind: 'server',
  });
  expect(hosts()).not.toContain('inventaire.io');
});

test('a WebP cover is made a JPEG, and anything that is no picture is dropped', async () => {
  setOtherLibraries(
    () => true,
    webp => webp.replace('webp', 'jpeg').replace('UklGR', '/9j/made'),
  );
  answers = [[/img\/entities/, 'UklGRabc']];
  await expect(libraryCover(HASH)).resolves.toBe(
    'data:image/jpeg;base64,/9j/madeabc',
  );
  answers = [[/img\/entities/, 'PGh0bWw+']];
  await expect(libraryCover(HASH)).resolves.toBeNull();
});

test('Search asks all three at once, and one that is down is passed over', async () => {
  answers = [
    [/dnb\.de/, DNB],
    [/bnf\.fr/, new Error('slow')],
    [/api\/search/, { results: [{ uri: 'wd:Q1' }] }],
    [/by-uris/, EDITION],
  ];
  const found = await searchLibraries('Grimms Märchen');
  expect(found.map(hit => hit.source)).toEqual(['dnb', 'inventaire']);
  answers = [[/dnb|bnf|inventaire/, new Error('down')]];
  await expect(searchLibraries('Grimms Märchen')).rejects.toThrow('down');
});

test('one that says it is busy is left alone for a while', async () => {
  answers = [[/inventaire/, { status: 429 }]];
  await searchLibraries('Momo');
  asked.length = 0;
  await searchLibraries('Momo');
  expect(hosts().sort()).toEqual(['catalogue.bnf.fr', 'services.dnb.de']);
});

test('a title is only believed when it is the book asked for', async () => {
  answers = [
    [/openlibrary/, { docs: [] }],
    [/api\/search/, { results: [{ uri: 'wd:Q1' }] }],
    [/by-uris/, EDITION],
  ];
  await expect(
    openLibrary.search('Momo', 'Michael Ende'),
  ).resolves.toMatchObject([{ title: 'Momo', source: 'inventaire' }]);
  await expect(openLibrary.search('श्यामची आई', '')).resolves.toEqual([]);
});
