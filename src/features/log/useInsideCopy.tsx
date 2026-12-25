// SPDX-License-Identifier: AGPL-3.0-or-later
/** Opens your copy to its pages (1.2, F27) over the page its 3D book is on, and closes it again. */
import React, { useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import type { View } from 'react-native';

import type { BookCopy } from '../../domain/bookCopy';
import { copyPages } from '../../domain/copyPages';
import type { CopyPage } from '../../domain/copyPages';
import { bookPage } from '../../domain/library';
import { useOwnPages } from '../../stores/bookPages';
import { usePickables } from '../../stores/bookPicks';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import type { OpenedFrom } from '../../ui/Book3D';
import { measureInWindow } from '../../ui/measure';
import { loadPageTypefaces } from '../../ui/pageTypefaces';
import { InsideCopy } from './InsideCopy';

type ViewRef = React.RefObject<React.ComponentRef<typeof View> | null>;

const FONTS_WAIT_MS = 800;

export function useInsideCopy(
  bookId: string,
  copy: BookCopy | null,
  /** The page it fills, and the closed book's place on it. */
  root: ViewRef,
  place: ViewRef,
  /**
   * A lent book has its own pages, and its owner's name over them. So has a Stoddle pick, `fixed`:
   * none can be added (1.2).
   */
  lent?: { title: string; pages: CopyPage[]; fixed?: boolean },
) {
  const window = useWindowDimensions();
  const [opened, setOpened] = useState<
    (OpenedFrom & { x: number; y: number; startAt: 'first' | 'mine' }) | null
  >(null);
  const loans = useLoans(state => state.loans);
  const own = useOwnPages(bookId);
  const { picked } = usePickables(bookId);
  const book = useLibrary(state => state.books.find(b => b.id === bookId));
  const sessions = useLibrary(state => state.sessions);
  const pages = useMemo(
    () =>
      copyPages(
        copy,
        loans
          .filter(loan => loan.bookId === bookId && loan.role === 'lender')
          .flatMap(({ id, peer, extras }) =>
            extras ? [{ name: peer.name, extras, loanId: id }] : [],
          ),
        own,
        picked,
      ),
    [copy, loans, bookId, own, picked],
  );

  async function openPages(from: OpenedFrom, startAt: 'first' | 'mine') {
    if (opened) return;
    const [page, closed] = await Promise.all([
      measureInWindow(root.current),
      measureInWindow(place.current),
      // The book opens without them if they take too long.
      Promise.race([
        loadPageTypefaces(),
        new Promise<void>(done => setTimeout(done, FONTS_WAIT_MS)),
      ]),
    ]);
    setOpened({
      ...from,
      startAt,
      x:
        page && closed
          ? closed.x - page.x + closed.width / 2
          : window.width / 2,
      y:
        page && closed
          ? closed.y - page.y + closed.height / 2
          : window.height / 2,
    });
  }

  return {
    /** It is open: the closed book is lifted off the page. */
    copyOpen: opened !== null,
    onPages: (from: OpenedFrom, startAt: 'first' | 'mine' = 'first') => {
      openPages(from, startAt).catch(error => console.warn('[copy]', error));
    },
    /** Drawn last on the page, over everything. */
    inside: opened ? (
      <InsideCopy
        seed={bookId}
        pages={lent?.pages ?? pages}
        title={lent?.title}
        staysNote={
          lent &&
          'It stays on your phone unless you give it back with the book.'
        }
        fixed={lent?.fixed}
        totalPages={book?.totalPages ?? 0}
        readAt={
          book
            ? bookPage(
                book,
                sessions.filter(s => s.bookId === bookId),
              )
            : 0
        }
        parts={opened.parts}
        from={opened}
        startAt={opened.startAt}
        onClosed={() => setOpened(null)}
      />
    ) : null,
  };
}
