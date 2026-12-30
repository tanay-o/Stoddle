// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Putting a new book on the shelf (1.1; shared since 1.2): a book you already have offers your own
 * copy first, so the shelf holds it once. The form and a scanned book's page both add this way.
 */
import { useState } from 'react';
import type { ReactNode } from 'react';

import { copyOnShelf } from '../../domain/circleBooks';
import { titleBy } from '../../domain/library';
import type {
  BookInputError,
  BookStatus,
  LibraryBook,
} from '../../domain/library';
import { keepFoundCover, pagesNeeded, useLibrary } from '../../stores/library';
import { adoptScan } from '../../stores/loans';
import { useConfirm } from '../../ui/useConfirm';

export interface NewBook {
  title: string;
  author: string;
  /** 0 when it isn't known. */
  totalPages: number;
  isbn?: string;
  cover?: string;
  olWork?: string;
  /** Filled in by an Open Library lookup the reader agreed to. */
  lookedUp?: boolean;
}

export function useAddBook(
  /** Your own copy was chosen, and has gained what it lacked. */
  onMine: (id: string) => void,
): {
  busy: boolean;
  /** Asks about a copy already on the shelf; `goOn` runs when there is none, or it's another book. */
  offerMine: (book: NewBook, goOn: () => void) => void;
  /** Adds it. Answers with its id, or what is missing. */
  add: (
    book: NewBook,
    status?: BookStatus,
  ) => Promise<{ id: string } | { errors: BookInputError[] }>;
  /** Render this where the book is added from. */
  sheet: ReactNode;
} {
  const [busy, setBusy] = useState(false);
  const { ask, sheet } = useConfirm();

  function offerMine(book: NewBook, goOn: () => void) {
    const { isbn, title, author, totalPages } = book;
    const found = copyOnShelf(useLibrary.getState().books, {
      title,
      author,
      totalPages,
      ...(isbn ? { isbn } : {}),
    });
    if (!found) {
      goOn();
      return;
    }
    const mine = found.book;
    const openMine = () => {
      openCopy(book, mine).catch(error => console.warn('[library]', error));
    };
    if (found.kind === 'same') {
      ask({
        message: `“${mine.title}” is already on your shelf.`,
        action: { title: 'Open my copy', onPress: openMine },
        afterClose: true,
      });
      return;
    }
    const theirs = `${titleBy(mine)} on your shelf has ${
      mine.totalPages > 0 ? `${mine.totalPages} pages` : 'no page count'
    }.`;
    ask({
      title: 'Is this the book on your shelf?',
      message:
        isbn && mine.isbn
          ? `${theirs} This is a different edition, with its own ISBN.`
          : totalPages > 0
          ? `${theirs} This one has ${totalPages}.`
          : theirs,
      action: { title: 'Use my copy', onPress: openMine },
      more: [{ title: 'Add as a new book', onPress: goOn }],
      afterClose: true,
    });
  }

  /** Your own copy gains only what it lacked: the scanned ISBN, the pages, a cover. */
  async function openCopy(book: NewBook, mine: LibraryBook) {
    setBusy(true);
    try {
      if (
        mine.totalPages === 0 &&
        book.totalPages > 0 &&
        book.totalPages >= pagesNeeded(mine.id)
      )
        await useLibrary.getState().setPages(mine.id, book.totalPages);
      if (book.isbn && !mine.isbn) await adoptScan(mine.id, book.isbn);
      if (book.cover) await keepFoundCover(mine.id, book.cover);
      onMine(mine.id);
    } finally {
      setBusy(false);
    }
  }

  async function add(
    { lookedUp, isbn, cover, olWork, ...book }: NewBook,
    status?: BookStatus,
  ) {
    setBusy(true);
    try {
      const result = await useLibrary.getState().addBook({
        ...book,
        ...(isbn ? { isbn } : {}),
        ...(cover ? { cover } : {}),
        ...(olWork ? { olWork } : {}),
        ...(status ? { status } : {}),
      });
      if (!result.ok) return { errors: result.errors };
      // Its details and editions come with it, in the same allowed lookup.
      if (lookedUp)
        useLibrary
          .getState()
          .fetchDetails(result.id)
          .catch(error => console.warn('[lookup]', error));
      return { id: result.id };
    } finally {
      setBusy(false);
    }
  }

  return { busy, offerMine, add, sheet };
}
