// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render, screen } from '@testing-library/react-native';

import type { Stuck } from '../../src/domain/stuck';
import { MyCover } from '../../src/features/MyCover';
import { useBookPages } from '../../src/stores/bookPages';
import { useLibrary } from '../../src/stores/library';

const note: Stuck = {
  id: 'n',
  item: { kind: 'note', colour: 'neon-Pink', shape: 'heart' },
  x: 160,
  y: 100,
};
const pages = [{ id: 'p', page: 40, stuck: [note] }];
const show = async (owned: boolean, worn: boolean) => {
  useLibrary.setState({
    books: [{ id: 'b', title: 'Dune', totalPages: 400, owned }] as never,
  });
  useBookPages.setState({ stuck: { b: { worn, pages } } });
  await render(<MyCover bookId="b" size="menu" binding="buckram" />);
  return screen.queryByTestId('cover-tabs', { includeHiddenElements: true });
};

test('a book you own wears its tabs, only with its own copy’s cover on', async () => {
  expect(await show(true, true)).toBeTruthy();
});

test('another cover has none', async () => {
  expect(await show(true, false)).toBeNull();
});

test('nor has a book you don’t own', async () => {
  expect(await show(false, true)).toBeNull();
});
