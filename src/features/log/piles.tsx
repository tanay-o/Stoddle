// SPDX-License-Identifier: AGPL-3.0-or-later
/** The four piles' names, and how a book is listed on one. Log and See all share them. */
import React from 'react';

import { bindingForTitle } from '../../domain/bindings';
import type { BookStatus, LibraryBook } from '../../domain/library';
import type { SheetAction } from '../../ui/ActionSheet';
import { formatDateTime } from '../../ui/format';
import { Row } from '../../ui/Group';
import {
  BookmarkIcon,
  ClockIcon,
  FinishedIcon,
  LogIcon,
  PauseIcon,
} from '../../ui/icons';
import { MyCover } from '../MyCover';
import { holdBook } from '../holdBook';

/** Where a copy is while a friend has it. */
export const LENT_TITLE = 'Lent';
/** The shelf the Stoddle picks can have to themselves (1.2). */
export const PICKS_TITLE = 'Stoddle picks';

export const PILE_TITLES: Record<BookStatus, string> = {
  reading: 'Reading now',
  next: 'Reading next',
  want: 'Want to read',
  finished: 'Finished',
  dnf: "Didn't finish",
};

/** The piles under the shelf, in Log's order. */
export const LOWER_PILES = ['next', 'want', 'finished', 'dnf'] as const;
/** Every shelf, as a menu lists them. */
export const PILE_ORDER: readonly BookStatus[] = ['reading', ...LOWER_PILES];

/** Each shelf's symbol in a menu. */
export const PILE_ICONS: Record<
  BookStatus,
  NonNullable<SheetAction['Icon']>
> = {
  reading: LogIcon,
  next: ClockIcon,
  want: BookmarkIcon,
  finished: FinishedIcon,
  dnf: PauseIcon,
};

/** "4.5 stars": a rating read out in words, as StoryGraph and Goodreads show it. */
export function ratingText(rating: number | null): string | null {
  if (rating === null) return null;
  return rating === 1 ? '1 star' : `${rating} stars`;
}

/** The line under a book's title on its pile. */
export function pileSubtitle(book: LibraryBook): (string | null)[] {
  switch (book.status) {
    case 'finished':
      return [
        book.author,
        book.finishedAt ? `Finished ${formatDateTime(book.finishedAt)}` : null,
        ratingText(book.rating),
      ];
    case 'dnf':
      return [
        book.author,
        book.stoppedPage ? `Stopped at page ${book.stoppedPage}` : null,
        book.dnfReason,
      ];
    default:
      return [book.author];
  }
}

export function PileRow({
  book,
  cover,
  own,
  onPress,
}: {
  book: LibraryBook;
  cover: string | undefined;
  own?: boolean;
  onPress: () => void;
}) {
  return (
    <Row
      title={book.title}
      serif
      subtitle={[
        book.stoddle ? 'Stoddle pick' : book.owned ? 'Owned' : null,
        pileSubtitle(book),
      ]
        .filter(Boolean)
        .join(' · ')}
      left={
        <MyCover
          bookId={book.id}
          binding={book.binding ?? bindingForTitle(book.title)}
          image={cover}
        />
      }
      own={own}
      chevron
      onPress={onPress}
      hold={holdBook(book.id)}
    />
  );
}
