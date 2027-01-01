// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  formatOf,
  openLibraryEditionUrl,
  parseEdition,
  parseSize,
  readFacts,
  seriesIn,
  seriesOfDoc,
  shapeOf,
  sizeLine,
  yearIn,
} from '../../src/domain/editionFacts';

test('an ISBN asks for its one record, and nothing else can be asked for', () => {
  expect(openLibraryEditionUrl('978-0-441-10402-4')).toBe(
    'https://openlibrary.org/isbn/9780441104024.json',
  );
  expect(openLibraryEditionUrl('../../x')).toBeNull();
  expect(openLibraryEditionUrl(null)).toBeNull();
});

test('sizes in any unit and order come out in centimetres, tallest first', () => {
  expect(parseSize('17.5 x 10.6 x 2.9 centimeters')).toEqual({
    height: 17.5,
    width: 10.6,
    thickness: 2.9,
  });
  expect(parseSize('5.1 x 0.8 x 7.8 inches')).toEqual({
    height: 19.8,
    width: 13,
    thickness: 2,
  });
  expect(parseSize('28 cm')).toEqual({
    height: 28,
    width: null,
    thickness: null,
  });
  for (const bad of ['', '20 x 13', '0 x 0 x 0 inches', '900 cm', null, 3])
    expect(parseSize(bad)).toBeNull();
});

test('a size is said as it is known', () => {
  expect(sizeLine({ height: 17.5, width: 10.6, thickness: 2.9 })).toBe(
    '17.5 × 10.6 cm',
  );
  expect(sizeLine({ height: 28, width: null, thickness: null })).toBe(
    '28 cm tall',
  );
  expect(sizeLine(null)).toBeNull();
});

test('the year is found in a date', () => {
  expect(yearIn('May 15, 1987')).toBe('1987');
  expect(yearIn('c2012')).toBe('2012');
  expect(yearIn('19870515')).toBeNull();
  expect(yearIn('soon')).toBeNull();
});

test('a series needs its number, so a publisher’s line isn’t taken for one', () => {
  expect(seriesIn(['Dune (3)'])).toEqual({ name: 'Dune', number: '3' });
  expect(seriesIn(['Earthsea Cycle: Book 1'])).toEqual({
    name: 'Earthsea Cycle',
    number: '1',
  });
  expect(seriesIn(['Discworld ; 12'])).toEqual({
    name: 'Discworld',
    number: '12',
  });
  expect(seriesIn(['Penguin classics'])).toBeNull();
  expect(seriesIn(['Everyman, 1984'])).toBeNull();
  expect(seriesIn(undefined)).toBeNull();
  expect(
    seriesOfDoc({ series_name: ['Earthsea'], series_position: ['2'] }),
  ).toEqual({ name: 'Earthsea', number: '2' });
  expect(seriesOfDoc({})).toBeNull();
});

test('formats are said plainly', () => {
  expect(formatOf('Mass Market Paperback')).toBe('Paperback, pocket size');
  expect(formatOf('hardback')).toBe('Hardcover');
  expect(formatOf('Unknown Binding')).toBeNull();
  expect(formatOf('LEATHER BOUND')).toBe('Leather bound');
});

test('an edition’s record gives its facts, the translator from wherever it is', () => {
  const book = parseEdition({
    publishers: ['Penguin Classics'],
    publish_date: 'November 26, 2002',
    languages: [{ key: '/languages/eng' }],
    contributions: ['Richard Zenith (Editor, Translator)'],
  });
  expect(book).toMatchObject({
    translated: true,
    series: null,
    facts: {
      publisher: 'Penguin Classics',
      year: '2002',
      language: 'eng',
      translator: 'Richard Zenith',
      size: null,
    },
  });
  expect(
    parseEdition({ contributors: [{ role: 'Translator', name: 'A. Bell' }] })
      ?.facts.translator,
  ).toBe('A. Bell');
  expect(
    parseEdition({ by_statement: 'Franz Kafka ; translated by Willa Muir.' })
      ?.facts.translator,
  ).toBe('Willa Muir');
  expect(
    parseEdition({
      contributors: [{ role: 'Cover Art', name: 'Jim Tierney' }],
    }),
  ).toMatchObject({ translated: false, facts: { translator: null } });
  expect(parseEdition(null)).toBeNull();
});

test('only a believable shape is drawn', () => {
  const near = shapeOf({ height: 17.5, width: 10.6, thickness: 2.9 });
  expect(near.wide).toBeCloseTo(0.606, 3);
  expect(near.thick).toBeCloseTo(0.166, 3);
  expect(shapeOf({ height: 20, width: 5, thickness: 1 })).toEqual({
    wide: 0,
    thick: 0,
  });
  expect(shapeOf({ height: 28, width: null, thickness: null }).wide).toBe(0);
  expect(shapeOf(null).wide).toBe(0);
});

test('facts read back from storage are checked; none is not the same as nothing known', () => {
  expect(readFacts(undefined)).toBeUndefined();
  expect(
    readFacts({
      publisher: 'Ace',
      year: '1987',
      size: { height: -1 },
      language: '<b>',
    }),
  ).toEqual({
    publisher: 'Ace',
    year: '1987',
    language: null,
    format: null,
    size: null,
    translator: null,
    originalTitle: null,
  });
});
