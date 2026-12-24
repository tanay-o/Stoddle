// SPDX-License-Identifier: AGPL-3.0-or-later
/** Opens your copy to its pages (1.2, F27) over the page its 3D book is on, and closes it again. */
import React, { useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import type { View } from 'react-native';

import type { BookCopy } from '../../domain/bookCopy';
import { copyPages } from '../../domain/copyPages';
import { useLoans } from '../../stores/loans';
import type { OpenedFrom } from '../../ui/Book3D';
import { measureInWindow } from '../../ui/measure';
import { InsideCopy } from './InsideCopy';

type ViewRef = React.RefObject<React.ComponentRef<typeof View> | null>;

export function useInsideCopy(
  bookId: string,
  copy: BookCopy | null,
  /** The page it fills, and the closed book's place on it. */
  root: ViewRef,
  place: ViewRef,
) {
  const window = useWindowDimensions();
  const [opened, setOpened] = useState<
    (OpenedFrom & { x: number; y: number }) | null
  >(null);
  const loans = useLoans(state => state.loans);
  const pages = useMemo(
    () =>
      copyPages(
        copy,
        loans
          .filter(loan => loan.bookId === bookId && loan.role === 'lender')
          .flatMap(({ peer, extras }) =>
            extras ? [{ name: peer.name, extras }] : [],
          ),
      ),
    [copy, loans, bookId],
  );

  async function openPages(from: OpenedFrom) {
    if (opened) return;
    const [page, book] = await Promise.all([
      measureInWindow(root.current),
      measureInWindow(place.current),
    ]);
    setOpened({
      ...from,
      x: page && book ? book.x - page.x + book.width / 2 : window.width / 2,
      y: page && book ? book.y - page.y + book.height / 2 : window.height / 2,
    });
  }

  return {
    /** It is open: the closed book is lifted off the page. */
    copyOpen: opened !== null,
    onPages: (from: OpenedFrom) => {
      openPages(from).catch(error => console.warn('[copy]', error));
    },
    /** Drawn last on the page, over everything. */
    inside: opened ? (
      <InsideCopy
        seed={bookId}
        pages={pages}
        parts={opened.parts}
        from={opened}
        onClosed={() => setOpened(null)}
      />
    ) : null,
  };
}
