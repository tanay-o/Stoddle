// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { processColor } from 'react-native';
import { render, renderHook } from '@testing-library/react-native';

import { bookTabs } from '../../src/domain/bookTabs';
import type { Stuck } from '../../src/domain/stuck';
import { NOTE_SHAPES, stationeryColour } from '../../src/domain/stationery';
import { useBookPages } from '../../src/stores/bookPages';
import { useShelfTabs } from '../../src/stores/bookTabs';
import { useLibrary } from '../../src/stores/library';
import { CoverTabs } from '../../src/ui/CoverTabs';

const note: Stuck = {
  id: 'n',
  item: { kind: 'note', colour: 'neon-Pink', shape: 'heart' },
  x: 160,
  y: 100,
};
const pages = [{ id: 'p', page: 40, stuck: [note] }];

test('a note is drawn in its own shape and colour', async () => {
  const view = await render(
    <CoverTabs tabs={bookTabs(pages, 400)} width={88} height={128} />,
  );
  const { d, fill } = view.getByTestId('cover-note', {
    includeHiddenElements: true,
  }).props;
  expect(d).toBe(NOTE_SHAPES.heart.path);
  expect(fill.payload).toBe(processColor(stationeryColour('neon-Pink').hex));
});

test('Shelf shows them only for a book you own that wears its own copy’s cover', async () => {
  const before = useLibrary.getState();
  const book = { totalPages: 400, title: 'Dune' };
  useLibrary.setState({
    books: [
      { ...book, id: 'mine', owned: true },
      { ...book, id: 'other', owned: true },
      { ...book, id: 'not', owned: false },
    ] as typeof before.books,
  });
  useBookPages.setState({
    stuck: {
      mine: { worn: true, pages },
      other: { worn: false, pages },
      not: { worn: true, pages },
    },
  });
  const { result, unmount } = await renderHook(() => useShelfTabs());
  expect(Object.keys(result.current)).toEqual(['mine']);
  expect(result.current.mine).toHaveLength(1);
  await unmount();
  useLibrary.setState(before, true);
  useBookPages.setState({ stuck: {} });
});
