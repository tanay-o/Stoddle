// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  catalogueTitle,
  catalogueUrl,
  inventaireBooksUrl,
  inventaireCoverUrl,
  inventaireSearchUrl,
  librariesFor,
  parseCatalogue,
  parseInventaireBooks,
  parseInventaireSearch,
  sourceLine,
  takeTurns,
} from '../../src/domain/otherLibraries';

/** Cut down from the libraries' real answers of 2026-12-30. */
const DNB = `<?xml version="1.0"?><searchRetrieveResponse><records><record><recordData>
<dc xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>Janosch erzählt Grimm's Märchen : fünfzig ausgewählte Märchen / mit Zeichn. von Janosch</dc:title>
  <dc:creator>Janosch [Verfasser]</dc:creator>
  <dc:creator>Gelberg, Hans-Joachim [Verfasser eines Nachworts]</dc:creator>
  <dc:publisher>Weinheim : Beltz u. Gelberg</dc:publisher>
  <dc:date>1988</dc:date><dc:language>ger</dc:language>
  <dc:identifier>978-3-407-80055-8 Festeinband : DM 28.00</dc:identifier>
  <dc:format>297 S.</dc:format>
</dc></recordData></record><record><recordData><dc xmlns:dc="x">
  <dc:title>Märchen zum Hören</dc:title><dc:format>2 CDs</dc:format>
</dc></recordData></record></records></searchRetrieveResponse>`;
const BNF = `<srw:records><srw:record><srw:recordData><oai_dc:dc>
  <dc:title>Contes de Grimm</dc:title>
  <dc:creator>Grimm, Jacob (1785-1863). Auteur du texte</dc:creator>
  <dc:creator>Grimm, Wilhelm (1786-1859). Auteur du texte</dc:creator>
  <dc:contributor>Dupont, Anne. Traducteur</dc:contributor>
  <dc:publisher>Chêne (Paris)</dc:publisher><dc:date>2009</dc:date>
  <dc:identifier>ISBN 9782812300950</dc:identifier>
  <dc:format>1 vol. (253 p.) : ill. en coul. ; 28 cm</dc:format>
  <dc:language>fre</dc:language>
</oai_dc:dc></srw:recordData></srw:record></srw:records>`;
const HASH = '2de70f6aabc574fff92b816b7388b2307bd187b8';
const INVENTAIRE = {
  entities: {
    'inv:70670fdfdb0d470434b4ec6cc640719a': {
      labels: { fromclaims: 'Momo (German Edition)' },
      claims: {
        'wdt:P1476': ['Momo (German Edition)'],
        'wdt:P577': ['2013-12-01'],
        'wdt:P123': ['wd:Q2420821'],
        'wdt:P212': ['978-3-522-20210-7'],
        'wdt:P407': ['wd:Q188'],
        'wdt:P629': ['wd:Q874381'],
      },
      image: { url: `/img/entities/${HASH}` },
    },
    'wd:Q874381': {
      labels: { en: 'Momo' },
      claims: { 'wdt:P50': ['wd:Q76498'], 'wdt:P577': ['1973'] },
      image: { url: 'https://upload.example/x.jpg' },
    },
    'wd:Q76498': { labels: { en: 'Michael Ende' }, claims: {} },
    'wd:Q2420821': { labels: { en: 'Thienemann Verlag' }, claims: {} },
  },
  redirects: { 'isbn:9783522202107': 'inv:70670fdfdb0d470434b4ec6cc640719a' },
};

test('the national libraries are asked only about their own country’s ISBNs', () => {
  expect(librariesFor('9783407800558')).toEqual(['inventaire', 'dnb']);
  expect(librariesFor('9782812300950')).toEqual(['inventaire', 'bnf']);
  expect(librariesFor('9780441104024')).toEqual(['inventaire']);
  // One bad check digit would make Inventaire refuse a whole batch.
  expect(librariesFor('9783407800550')).toEqual([]);
});

test('requests hold an ISBN or the words, and nothing that means more to a search', () => {
  expect(catalogueUrl('dnb', { isbn: '3-407-80055-X' })).toContain(
    encodeURIComponent('isbn=9783407800558'),
  );
  const words = catalogueUrl('bnf', { words: 'conte" or bib.isbn any "9' })!;
  expect(decodeURIComponent(words)).toContain(
    'bib.anywhere all "conte or bib isbn any 9" and',
  );
  expect(catalogueUrl('dnb', { words: ' ?! ' })).toBeNull();
  expect(inventaireSearchUrl('…')).toBeNull();
  expect(inventaireBooksUrl(['https://evil.example'])).toBeNull();
  expect(inventaireCoverUrl('../../x')).toBeNull();
  expect(inventaireCoverUrl(HASH)).toBe(
    `https://inventaire.io/img/entities/300x500/${HASH}`,
  );
});

test('a German record: the title alone, who wrote it, and its edition', () => {
  expect(parseCatalogue(DNB, 'dnb')).toEqual([
    {
      title: "Janosch erzählt Grimm's Märchen",
      author: 'Janosch',
      totalPages: 297,
      coverId: null,
      workId: null,
      year: '1988',
      isbn: '9783407800558',
      source: 'dnb',
      facts: {
        publisher: 'Beltz u. Gelberg',
        year: '1988',
        language: 'ger',
        format: 'Hardcover',
        size: null,
        translator: null,
        originalTitle: null,
        source: 'dnb',
      },
    },
  ]);
});

test('a French record: names the usual way round, translator and height', () => {
  expect(parseCatalogue(BNF, 'bnf')[0]).toMatchObject({
    title: 'Contes de Grimm',
    author: 'Jacob Grimm, Wilhelm Grimm',
    totalPages: 253,
    facts: {
      publisher: 'Chêne',
      translator: 'Anne Dupont',
      size: { height: 28, width: null, thickness: null },
    },
  });
  expect(parseCatalogue('<html>Sign in to this Wi-Fi</html>', 'bnf')).toEqual(
    [],
  );
});

test('titles lose what a catalogue adds', () => {
  expect(
    catalogueTitle('Anton & der Märchenm[o]nd / Janosch Walte ; mit'),
  ).toBe('Anton & der Märchenmond');
  expect(catalogueTitle('Heidi [Elektronische Ressource]')).toBe('Heidi');
});

test('an Inventaire edition takes its author from its work', () => {
  const found = parseInventaireBooks(INVENTAIRE, [
    'isbn:9783522202107',
    'isbn:9783407800558',
  ]);
  expect(Object.keys(found)).toEqual(['isbn:9783522202107']);
  expect(found['isbn:9783522202107']).toMatchObject({
    title: 'Momo',
    author: 'Michael Ende',
    isbn: '9783522202107',
    coverHash: HASH,
    facts: { publisher: 'Thienemann Verlag', year: '2013', language: 'ger' },
  });
  // A work's picture from elsewhere is not asked for.
  expect(
    parseInventaireBooks(INVENTAIRE, ['wd:Q874381'])['wd:Q874381'],
  ).toMatchObject({
    title: 'Momo',
    year: '1973',
    facts: { publisher: null, year: null },
  });
  expect(
    parseInventaireBooks(INVENTAIRE, ['wd:Q874381'])['wd:Q874381'],
  ).not.toHaveProperty('coverHash');
  expect(parseInventaireBooks(null, ['wd:Q1'])).toEqual({});
  expect(
    parseInventaireSearch({ results: [{ uri: 'wd:Q874381' }, { uri: 'x' }] }),
  ).toEqual(['wd:Q874381']);
});

test('the libraries take turns in the list, and each is named with the day', () => {
  expect(takeTurns([[1, 2, 3], [], [4]])).toEqual([1, 4, 2, 3]);
  expect(sourceLine('bnf', '2026-12-30')).toBe(
    'Details from the National Library of France, 30 December 2026.',
  );
  expect(sourceLine('inventaire', '2027-01-02')).toBe(
    'Details from Inventaire, 2 January 2027.',
  );
});
