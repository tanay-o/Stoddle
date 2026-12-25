// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cover of a book on your shelf, with the tabs, strips and notes that stick out of your copy
 * (1.2): the same wherever the book is shown. Shelf and the book view draw their own, since those
 * covers move. Use the plain `BookCover` for a book that isn't yours, or a cover not saved yet.
 */
import React from 'react';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useCoverTabs } from '../stores/bookTabs';
import { BookCover } from '../ui/BookCover';
import { CoverTabs } from '../ui/CoverTabs';
import { coverSizes } from '../ui/theme';

export function MyCover({
  bookId,
  size = 'row',
  ...cover
}: { bookId: string } & ComponentProps<typeof BookCover>) {
  const tabs = useCoverTabs(bookId);
  const box = coverSizes[size];
  return (
    <View style={box}>
      {tabs.length > 0 ? <CoverTabs tabs={tabs} {...box} /> : null}
      <BookCover size={size} {...cover} />
    </View>
  );
}
