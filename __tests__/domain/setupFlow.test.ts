// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  closingKind,
  pageAfter,
  setupPages,
  stepOf,
} from '../../src/domain/setupFlow';
import type { SetupFacts } from '../../src/domain/setupFlow';

const facts: SetupFacts = {
  way: 'first',
  broughtBooks: false,
  internet: 'ask',
  online: true,
  picksOffered: true,
};

test('a new reader sees every page', () => {
  const all = [
    'name',
    'look',
    'theme',
    'genres',
    'style',
    'languages',
    'interests',
    'internet',
    'nearby',
    'share',
    'book',
    'picks',
    'closing',
  ];
  expect(setupPages(facts)).toEqual(all);
  expect(setupPages({ ...facts, way: 'keep' })).toEqual(all);
  expect(setupPages({ ...facts, way: 'new' })).toEqual(all);
});

test('a restored profile is not asked for again, only the theme and what others see', () => {
  expect(setupPages({ ...facts, way: 'restored' })).toEqual([
    'theme',
    'internet',
    'nearby',
    'share',
    'book',
    'picks',
    'closing',
  ]);
});

test.each([
  { internet: 'never' as const },
  { online: false },
  { picksOffered: false },
  { broughtBooks: true },
])(
  'the picks are not offered when a file brought books or their covers cannot come: %j',
  change => {
    expect(setupPages({ ...facts, ...change })).not.toContain('picks');
  },
);

test('the internet page comes before every page that could look something up', () => {
  const pages = setupPages(facts);
  for (const page of ['book', 'picks', 'closing'] as const)
    expect(pages.indexOf('internet')).toBeLessThan(pages.indexOf(page));
});

test('each page leads to the next, and one left out meanwhile leads to the end', () => {
  const pages = setupPages({ ...facts, online: false });
  expect(pageAfter('name', pages)).toBe('look');
  expect(pageAfter('book', pages)).toBe('closing');
  expect(pageAfter('picks', pages)).toBe('closing');
  expect(pageAfter('closing', pages)).toBe('closing');
});

test('pages that belong together light one icon', () => {
  expect(stepOf('theme')).toBe(stepOf('look'));
  for (const page of ['style', 'languages', 'interests'] as const)
    expect(stepOf(page)).toBe(stepOf('genres'));
  expect(stepOf('share')).toBe(stepOf('nearby'));
  expect(stepOf('name')).toBe(0);
  expect(stepOf('picks')).toBe(stepOf('book'));
  expect(stepOf('closing')).toBe(-1);
});

test('the last page waits for covers only when they can come', () => {
  const waiting = { coversMissing: 14, internet: 'ask', online: true } as const;
  expect(closingKind(waiting)).toBe('covers');
  expect(closingKind({ ...waiting, coversMissing: 0 })).toBe('card');
  expect(closingKind({ ...waiting, online: false })).toBe('card');
  expect(closingKind({ ...waiting, internet: 'never' })).toBe('card');
});
