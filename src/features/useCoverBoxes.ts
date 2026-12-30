// SPDX-License-Identifier: AGPL-3.0-or-later
/** How large the covers of several books on this phone are, for a page that lines them up (2026-12-31). */
import { useMemo } from 'react';

import type { Box } from '../domain/bookBox';
import { useLibrary } from '../stores/library';
import { coverBox } from '../ui/coverBox';
import type { CoverSize } from '../ui/coverBox';

export function useCoverBoxes(
  size: CoverSize,
  books: readonly { id: string; image?: string }[],
): { boxes: Box[]; tallest: number } {
  const details = useLibrary(state => state.details);
  return useMemo(() => {
    const boxes = books.map(book =>
      coverBox(size, book.image, details[book.id]?.edition?.size),
    );
    return { boxes, tallest: Math.max(0, ...boxes.map(box => box.height)) };
  }, [size, books, details]);
}
