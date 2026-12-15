// SPDX-License-Identifier: AGPL-3.0-or-later
import { bindingReasonText, bindings } from '../../src/domain/coverStatus';

const book = (id: string) => ({ id, title: id, author: '' });

test('every book without a cover is a binding, with why', () => {
  expect(
    bindings(
      [book('a'), book('b'), book('c'), book('d'), book('e')],
      { a: 'data:image/jpeg;base64,A' },
      { b: 'notFound', c: 'unreachable', d: 'notFound' },
      new Set(['d']),
    ).map(b => [b.id, b.reason]),
  ).toEqual([
    ['b', 'notFound'],
    ['c', 'unreachable'],
    ['d', 'takenOff'],
    ['e', 'waiting'],
  ]);
});

test('waiting says Never when lookups are off', () => {
  expect(bindingReasonText('waiting', false)).toBe('Waiting to be looked up.');
  expect(bindingReasonText('waiting', true)).toBe(
    'Internet lookups is set to Never.',
  );
});
