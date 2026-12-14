// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  base64Size,
  circleBookKey,
  coverHoldsFromDoc,
  holdersOf,
  imageMime,
  pickCircleCover,
  splitDataUri,
} from '../../src/domain/circleCoverPick';
import type { PublishedCover } from '../../src/domain/circleCoverPick';

const H = (c: string) => c.repeat(64);
const cover = (over: Partial<PublishedCover>): PublishedCover => ({
  book: 'main',
  by: 'off1a',
  hash: H('a'),
  size: 10,
  mime: 'image/jpeg',
  at: 1,
  of: '9780441172719',
  ...over,
});

test('the cover chosen last wins, so a shared cover takes over', () => {
  const old = cover({ by: 'off1admin', hash: H('a'), at: 1 });
  const shared = cover({ by: 'off1m', hash: H('b'), at: 5 });
  expect(pickCircleCover([old, shared], 'main', new Set(['off1admin']))).toBe(
    shared,
  );
});

test("on a tie an admin's wins, then the lower hash; other books and an empty list give nothing", () => {
  const member = cover({ by: 'off1m', hash: H('0'), at: 3 });
  const admin = cover({ by: 'off1admin', hash: H('f'), at: 3 });
  expect(pickCircleCover([member, admin], 'main', new Set(['off1admin']))).toBe(
    admin,
  );
  const low = cover({ by: 'off1x', hash: H('1'), at: 3 });
  expect(pickCircleCover([member, low], 'main', new Set())).toBe(member);
  expect(pickCircleCover([member], 'other', new Set())).toBeNull();
  expect(pickCircleCover([], 'main', new Set())).toBeNull();
});

test("a cover held for the book as it was before an edit doesn't count", () => {
  const old = cover({ of: 'title:Dune/F. Herbert', at: 9 });
  const now = cover({ hash: H('b'), at: 1 });
  expect(pickCircleCover([old, now], 'main', new Set(), '9780441172719')).toBe(now);
  expect(pickCircleCover([old], 'main', new Set(), '9780441172719')).toBeNull();
});

test('holders: members nearby first, each once, never this phone', () => {
  const list = [
    cover({ by: 'off1far' }),
    cover({ by: 'off1near' }),
    cover({ by: 'off1me' }),
    cover({ by: 'off1far' }),
    cover({ by: 'off1other', hash: H('b') }),
  ];
  expect(
    holdersOf(list, 'main', H('a'), 'off1me', new Set(['off1near'])),
  ).toEqual(['off1near', 'off1far']);
});

test("a member doc's holds are read from JSON text, and anything malformed is skipped", () => {
  const good = { hash: H('c'), size: 2000, mime: 'image/png', at: 7, of: 'title:Dune/Frank Herbert' };
  const doc = {
    coverHolds: {
      main: { kind: 'text', value: JSON.stringify(good) },
      b2: JSON.stringify({ ...good, hash: 'short' }),
      b3: JSON.stringify({ ...good, mime: 'image/gif' }),
      b4: JSON.stringify({ ...good, size: 5_000_000 }),
      b5: JSON.stringify({ ...good, of: undefined }),
    },
  };
  expect(coverHoldsFromDoc(doc, 'off1a')).toEqual([
    { book: 'main', by: 'off1a', ...good },
  ]);
  expect(coverHoldsFromDoc(null, 'off1a')).toEqual([]);
});

test('bytes: JPEG and PNG are told apart, anything else is refused; sizes and data URIs', () => {
  expect(imageMime('/9j/4AAQ')).toBe('image/jpeg');
  expect(imageMime('iVBORw0KGgoAAA')).toBe('image/png');
  expect(imageMime('R0lGODlh')).toBeNull();
  expect(base64Size('AAAA')).toBe(3);
  expect(base64Size('AAA=')).toBe(2);
  expect(base64Size('AA==')).toBe(1);
  expect(splitDataUri('data:image/png;base64,iVBOR')).toEqual({
    base64: 'iVBOR',
    mime: 'image/png',
  });
  expect(splitDataUri('data:image/gif;base64,R0l')).toBeNull();
});

test('a circle book is its ISBN, else its title and author', () => {
  expect(circleBookKey({ isbn: '9780441172719', title: 'Dune', author: 'F' })).toBe('9780441172719');
  expect(circleBookKey({ title: ' Dune ', author: 'Frank Herbert ' })).toBe('title:Dune/Frank Herbert');
});
