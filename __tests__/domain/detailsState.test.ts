// SPDX-License-Identifier: AGPL-3.0-or-later
import { detailsStatus } from '../../src/domain/detailsState';

const base = {
  hasDetails: false,
  hasEditions: false,
  inFlight: false,
  online: true,
  consent: 'always' as const,
  failed: false,
  hasCover: true,
  editionCovers: 3,
};

test('a book with its details and editions needs no bubble', () => {
  expect(detailsStatus({ ...base, hasDetails: true, hasEditions: true })).toBe('have');
});

test('while the lookup runs it is downloading', () => {
  expect(detailsStatus({ ...base, inFlight: true })).toBe('downloading');
});

test('offline, or waiting for you to say yes, it will download', () => {
  expect(detailsStatus({ ...base, online: false })).toBe('will');
  expect(detailsStatus({ ...base, consent: 'ask' })).toBe('will');
});

test('with lookups off, it says lookups are off rather than promising a download (0.11.0)', () => {
  expect(detailsStatus({ ...base, consent: 'never' })).toBe('off');
});

test('looked up, but no cover anywhere for this book: it says so, to be fixed (0.11.0)', () => {
  const looked = { ...base, hasDetails: true, hasEditions: true };
  expect(detailsStatus({ ...looked, hasCover: false, editionCovers: 0 })).toBe('noCover');
  // A cover to open among the editions, or one worn already: nothing to fix.
  expect(detailsStatus({ ...looked, hasCover: false, editionCovers: 2 })).toBe('have');
  expect(detailsStatus({ ...looked, hasCover: true, editionCovers: 0 })).toBe('have');
});

test('a lookup that came back empty or failed says so, and can be tried again', () => {
  expect(detailsStatus({ ...base, failed: true })).toBe('failed');
});

test('details without editions, or editions without details, still need the lookup', () => {
  expect(detailsStatus({ ...base, hasDetails: true })).toBe('will');
  expect(detailsStatus({ ...base, hasEditions: true, inFlight: true })).toBe('downloading');
});
