// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { ReadersRow } from '../../src/features/circle/ReadersRow';

const hidden = { includeHiddenElements: true };
const readers = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    address: `off1r${i}`,
    name: `Reader ${i}`,
  }));

test('up to five avatars, then +3, and how many read', async () => {
  await render(<ReadersRow readers={readers(8)} />);
  expect(screen.getAllByTestId('avatar', hidden)).toHaveLength(5);
  expect(screen.getByText('+3')).toBeTruthy();
  expect(screen.getByText('8 reading')).toBeTruthy();
});

test('four readers: four avatars and no +', async () => {
  await render(<ReadersRow readers={readers(4)} />);
  expect(screen.getAllByTestId('avatar', hidden)).toHaveLength(4);
  expect(screen.queryByText(/^\+/)).toBeNull();
  expect(screen.getByText('4 reading')).toBeTruthy();
});

test('nobody reading yet shows nothing', async () => {
  await render(<ReadersRow readers={[]} />);
  expect(screen.queryByText(/reading/)).toBeNull();
});
