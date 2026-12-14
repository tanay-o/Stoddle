// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  SHARED_COLLECTION,
  contributionsFromDoc,
  contributionValue,
} from '../../src/domain/contributions';

const doc = (shared: Record<string, unknown>) => ({
  [SHARED_COLLECTION]: shared,
});

test('a quote, a thought and a cover id travel as small JSON, and read back', () => {
  const quote = {
    book: 'main',
    kind: 'quote' as const,
    text: 'All we have to decide…',
    page: 50,
    at: 2,
  };
  const cover = { book: 'main', kind: 'cover' as const, coverId: 12345, at: 1 };
  const value = contributionValue(quote);
  expect(value.kind).toBe('text');
  const read = contributionsFromDoc(
    doc({ s1: value, c1: contributionValue(cover) }),
    'off1ada',
  );
  expect(read).toEqual([
    { key: 'c1', by: 'off1ada', ...cover },
    { key: 's1', by: 'off1ada', ...quote },
  ]);
});

test('anything malformed, too long or of an unknown kind is left out', () => {
  const read = contributionsFromDoc(
    doc({
      a: {
        kind: 'text',
        value: '{"book":"main","kind":"quote","text":"","at":1}',
      },
      b: {
        kind: 'text',
        value: JSON.stringify({
          book: 'main',
          kind: 'quote',
          text: 'x'.repeat(2001),
          at: 1,
        }),
      },
      c: {
        kind: 'text',
        value: JSON.stringify({
          book: 'main',
          kind: 'cover',
          coverId: -1,
          at: 1,
        }),
      },
      d: {
        kind: 'text',
        value: JSON.stringify({ book: 'main', kind: 'photo', at: 1 }),
      },
      e: { kind: 'text', value: 'not json' },
    }),
    'off1ada',
  );
  expect(read).toEqual([]);
  expect(contributionsFromDoc(null, 'off1ada')).toEqual([]);
});
