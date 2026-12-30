// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cover of a book on your shelf, with the tabs, strips and notes that stick out of your copy
 * (1.2): the same wherever the book is shown. Shelf and the book view draw their own, since those
 * covers move. Use the plain `BookCover` for a book that isn't yours, or a cover not saved yet.
 */
import React, { useMemo } from 'react';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useCoverTabs } from '../stores/bookTabs';
import { usePrintedSize } from '../stores/printedSizes';
import { BookCover, CoverRoom } from '../ui/BookCover';
import { coverBox } from '../ui/coverBox';
import { CoverTabs } from '../ui/CoverTabs';

export function MyCover({
  bookId,
  size = 'row',
  ...cover
}: { bookId: string } & ComponentProps<typeof BookCover>) {
  const tabs = useCoverTabs(bookId);
  const printed = usePrintedSize(bookId);
  const { image } = cover;
  const box = useMemo(
    () => coverBox(size, image, printed),
    [size, image, printed],
  );
  return (
    <CoverRoom size={size} box={box}>
      <View style={box}>
        {tabs.length > 0 ? <CoverTabs tabs={tabs} {...box} /> : null}
        <BookCover size={size} box={box} {...cover} />
      </View>
    </CoverRoom>
  );
}
