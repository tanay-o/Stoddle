// SPDX-License-Identifier: AGPL-3.0-or-later
import { resultRow } from '../../src/features/log/useFindOnline';

const found = {
  title: 'Piranesi',
  author: 'Susanna Clarke',
  totalPages: 272,
  coverId: 1,
};

test('a result is its title, then what tells it from the others', () => {
  expect(resultRow(found)).toEqual({
    title: 'Piranesi',
    detail: 'Susanna Clarke · 272 pages',
  });
  expect(resultRow({ ...found, author: '', totalPages: null })).toEqual({
    title: 'Piranesi',
  });
});

test('a result found by its title alone says to check the author', () => {
  expect(resultRow({ ...found, titleOnly: true }).detail).toBe(
    'Susanna Clarke · 272 pages · same title, check the author',
  );
});
