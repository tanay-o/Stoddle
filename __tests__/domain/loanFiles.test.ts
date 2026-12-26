// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  LOAN_FILE_KINDS,
  MOST_LETTERS,
  fileNameOf,
  fromBytes,
  readEarlier,
  readFileName,
  readInside,
  readLentPage,
  sentLines,
  toBytes,
} from '../../src/domain/loanFiles';
import { decodeLoanSignal, encodeLoanSignal } from '../../src/domain/loans';

test('every file’s name says what it is, and the front keeps its 1.1 name', () => {
  expect(fileNameOf('L1', 'front')).toBe('L1.jpg');
  for (const kind of LOAN_FILE_KINDS) {
    const pageId = kind === 'page' || kind === 'left' ? 'P1' : '';
    expect(readFileName(fileNameOf('L1', kind, pageId))).toEqual({
      loanId: 'L1',
      kind,
      pageId,
    });
  }
  for (const bad of [
    '',
    '.jpg',
    'L1.png',
    'L1.page..json',
    '../L1.jpg',
    'L1.left.a/b.json',
  ])
    expect(readFileName(bad)).toBeNull();
});

test('any words survive the way as bytes', () => {
  const body = JSON.stringify({ quotes: [{ text: 'é “हिन्दी” 📖', page: 1 }] });
  const bytes = toBytes(body);
  expect(bytes).toMatch(/^[A-Za-z0-9+/=]+$/);
  expect(readInside(fromBytes('inside', bytes))?.quotes[0]!.text).toBe(
    'é “हिन्दी” 📖',
  );
});

test('what is broken or too large is kept as nothing', () => {
  expect(fromBytes('page', toBytes('{"id":"a"}'))).toBe('');
  expect(fromBytes('inside', '%%%')).toBe('');
  expect(fromBytes('front', 'A'.repeat(MOST_LETTERS + 1))).toBe('');
});

test('a page from another phone keeps only what this one can draw', () => {
  const page = { id: 'a', page: 3, kind: 'written', text: 'x'.repeat(9000) };
  expect(readLentPage(JSON.stringify(page))).toMatchObject({
    marks: [],
    stuck: [],
    drawing: [],
    photo: null,
    earlier: null,
  });
  expect(readLentPage(JSON.stringify(page))!.text).toHaveLength(8000);
  for (const bad of [
    { ...page, page: -1 },
    { ...page, kind: 'film' },
    { ...page, id: '../a' },
    { ...page, kind: 'photo', photo: 'https://example.com/a.jpg' },
  ])
    expect(readLentPage(JSON.stringify(bad))).toBeNull();
});

test('earlier readers come with a name only when one was sent', () => {
  const extras = { quotes: [{ text: 'Q', page: 1 }] };
  expect(
    readEarlier(
      JSON.stringify({
        readers: [{ name: 'Jonah', extras }, { name: null, extras }, null, 4],
      }),
    ),
  ).toEqual([
    { name: 'Jonah', extras },
    { name: null, extras },
  ]);
  expect(readEarlier('[]')).toEqual([]);
});

test('the lender’s list has one line for the covers, and shows what is going', () => {
  const file = (name: string, label: string, done = false) => ({
    name,
    label,
    done,
    way: 'out' as const,
  });
  expect(
    sentLines(
      [
        file('a', 'The cover and spine', true),
        file('b', 'The cover and spine', true),
        file('c', 'Page 58'),
        file('d', 'Page 60'),
      ],
      { name: 'c', percentage: 60 },
    ),
  ).toEqual([
    { label: 'The cover and spine', percentage: 100, state: 'there' },
    { label: 'Page 58', percentage: 60, state: 'going' },
    { label: 'Page 60', percentage: 0, state: 'waiting' },
  ]);
});

test('a signal tells which files are here; one from 1.1 says nothing about them', () => {
  const have = ['L1.jpg'];
  expect(
    decodeLoanSignal(
      encodeLoanSignal({ rc: 'loan', id: 'L1', t: 'accept', have }),
    ),
  ).toEqual({ rc: 'loan', id: 'L1', t: 'accept', have });
  expect(decodeLoanSignal('{"rc":"loan","id":"L1","t":"accept"}')).toEqual({
    rc: 'loan',
    id: 'L1',
    t: 'accept',
  });
  expect(
    decodeLoanSignal('{"rc":"loan","id":"L1","t":"accept","have":[1,"a"]}'),
  ).toMatchObject({ have: ['a'] });
});
