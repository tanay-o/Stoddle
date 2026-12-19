// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle's book and your own copy of it (1.1): the From your shelf group both forms show, and
 * the questions asked before a circle book is linked to your shelf.
 */
import React from 'react';

import { bindingForTitle } from '../../domain/bindings';
import { matchLibraryBook } from '../../domain/circleBooks';
import type { LibraryBook } from '../../domain/library';
import { useLibrary } from '../../stores/library';
import { BookCover } from '../../ui/BookCover';
import { Group, Row } from '../../ui/Group';
import { insets } from '../../ui/theme';
import { useConfirm } from '../../ui/useConfirm';

export function ShelfBookGroup({
  bookId,
  onChoose,
  onClear,
}: {
  /** The book picked, or null. */
  bookId: string | null;
  onChoose: () => void;
  onClear: () => void;
}) {
  const book = useLibrary(s => s.books.find(b => b.id === bookId));
  const cover = useLibrary(s => (bookId ? s.covers[bookId] : undefined));
  const empty = useLibrary(s => s.books.length === 0);
  if (!book)
    return empty ? null : (
      <Group footer="Or type the book in below.">
        <Row title="From your shelf" tone="accent" chevron onPress={onChoose} />
      </Group>
    );
  return (
    <Group
      header="From your shelf"
      inset={insets.cover}
      footer={[
        'The circle sees your pages and reading times in this book. Your notes and quotes stay on your phone unless you share them.',
        book.totalPages === 0
          ? 'Your copy has no page count yet: the one you type below is saved to it too.'
          : null,
      ]
        .filter(Boolean)
        .join('\n')}
    >
      <Row
        title={book.title}
        serif
        subtitle={book.author}
        left={
          <BookCover
            binding={book.binding ?? bindingForTitle(book.title)}
            image={cover}
          />
        }
        chevron
        onPress={onChoose}
        accessibilityLabel={`${book.title}, ${book.author}. Choose another book`}
      />
      <Row title="Type a book in instead" tone="accent" onPress={onClear} />
    </Group>
  );
}

/** What the reader decided: which library book it is (null makes a new one), and where it stays. */
export interface ShelfChoice {
  libraryBookId: string | null;
  keepPile?: true;
}

interface Question {
  circleId: string | null;
  book: { title: string; author: string; isbn?: string; totalPages: number };
  /** Already picked from the shelf, so only a re-read is asked about. */
  picked?: string | null;
  /** Linking would move a finished book to Reading now, which nobody has agreed to yet. */
  askReread?: boolean;
}

const pagesOf = (book: LibraryBook) =>
  book.totalPages > 0 ? `${book.totalPages} pages` : 'no page count';

/**
 * Finds your copy of a circle's book, asking only when it isn't sure or when a finished book would
 * be read again. `then` runs with the answer; on Cancel it doesn't run. Render `sheet`.
 */
export function useShelfMatch(): {
  match: (question: Question, then: (choice: ShelfChoice) => void) => void;
  sheet: React.ReactNode;
} {
  const { ask, sheet } = useConfirm();

  function match(
    { circleId, book, picked, askReread }: Question,
    then: (choice: ShelfChoice) => void,
  ) {
    const { books, links } = useLibrary.getState();

    function settle(mine: LibraryBook) {
      if (!askReread || mine.status !== 'finished')
        return then({ libraryBookId: mine.id });
      ask({
        title: 'Reading it again?',
        message: `“${mine.title}” is on Finished. Reading it again moves it to Reading now and keeps your earlier dates and rating.`,
        action: {
          title: 'Read Again',
          onPress: () => then({ libraryBookId: mine.id }),
        },
        more: [
          {
            title: 'Keep on Finished',
            onPress: () => then({ libraryBookId: mine.id, keepPile: true }),
          },
        ],
        afterClose: true,
      });
    }

    const chosen = books.find(b => b.id === picked);
    if (chosen) return settle(chosen);
    const found = matchLibraryBook(books, links, circleId, book);
    if (!found) return then({ libraryBookId: null });
    if (found.kind === 'same') return settle(found.book);
    ask({
      title: 'Is this the book on your shelf?',
      message: `“${found.book.title}” by ${
        found.book.author
      } on your shelf has ${pagesOf(found.book)}. The circle's book has ${
        book.totalPages
      }.`,
      action: { title: 'Use My Copy', onPress: () => settle(found.book) },
      more: [
        {
          title: 'Add as a New Book',
          onPress: () => then({ libraryBookId: null }),
        },
      ],
      afterClose: true,
    });
  }

  return { match, sheet };
}
