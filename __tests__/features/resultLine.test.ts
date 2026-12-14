// SPDX-License-Identifier: AGPL-3.0-or-later
import { resultLine } from '../../src/features/log/useFindOnline';

test('a result found by its title alone says to check the author', () => {
  const found = {
    title: 'Piranesi',
    author: 'Susanna Clarke',
    totalPages: 272,
    coverId: 1,
  };
  expect(resultLine(found)).toBe('Piranesi · Susanna Clarke · 272 pages');
  expect(resultLine({ ...found, titleOnly: true })).toBe(
    'Piranesi · Susanna Clarke · 272 pages · same title, check the author',
  );
});
