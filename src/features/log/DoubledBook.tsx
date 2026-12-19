// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * "“Dune” is on your shelf twice" (1.1): one row under Reading now while a book is there twice,
 * one double at a time. Its sheet says what merging keeps, and nothing is merged without a tap.
 */
import React, { useEffect, useMemo, useState } from 'react';

import { doubledBooks } from '../../domain/circleBooks';
import type { LibraryBook } from '../../domain/library';
import { mergeConflict, mergedPages } from '../../domain/mergeBooks';
import { useCircles } from '../../stores/circles';
import { onLoanIds, useDoubles } from '../../stores/doubles';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { Group, Row } from '../../ui/Group';
import { useConfirm } from '../../ui/useConfirm';
import { circlesOfBook } from './bookCircles';
import { ratingText } from './piles';

const FAILED = "The two copies couldn't be merged. Both are still here.";

/** How long a review may be on a button. */
const REVIEW_SHORT = 40;

const pagesOf = (book: LibraryBook) =>
  book.totalPages > 0 ? `${book.totalPages} pages` : 'no page count';

/** "4 stars · “Sand everywhere”": a copy's own rating and review, on the button that keeps them. */
export function answersLine({
  rating,
  review,
}: Pick<LibraryBook, 'rating' | 'review'>): string {
  const short =
    review !== null && review.length > REVIEW_SHORT
      ? `${review.slice(0, REVIEW_SHORT).trimEnd()}…`
      : review;
  return [ratingText(rating), short === null ? null : `“${short}”`]
    .filter(Boolean)
    .join(' · ');
}

export function DoubledBook() {
  const books = useLibrary(state => state.books);
  const links = useLibrary(state => state.links);
  const loans = useLoans(state => state.loans);
  const kept = useDoubles(state => state.kept);
  const { ask, sheet } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (useDoubles.getState().kept === null)
      useDoubles
        .getState()
        .load()
        .catch(error => console.warn('[doubles]', error));
  }, []);

  const pair = useMemo(
    () =>
      kept === null
        ? undefined
        : doubledBooks(books, { links, onLoan: onLoanIds(loans), kept })[0],
    [books, links, loans, kept],
  );
  if (!pair) return null;
  const [a, b] = pair;

  async function merge(answersFrom?: string) {
    setBusy(true);
    setFailed(false);
    try {
      await useDoubles.getState().merge(a.id, b.id, answersFrom);
    } catch (error) {
      console.warn('[doubles]', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function askAnswers() {
    if (!mergeConflict(a, b)) {
      merge().catch(() => {});
      return;
    }
    ask({
      title: 'Which rating and review do you want to keep?',
      message: 'Your two copies say different things.',
      action: {
        title: answersLine(a),
        onPress: () => {
          merge(a.id).catch(() => {});
        },
      },
      more: [
        {
          title: answersLine(b),
          onPress: () => {
            merge(b.id).catch(() => {});
          },
        },
      ],
    });
  }

  function open() {
    const { links: linked, sessions } = useLibrary.getState();
    const { circles } = useCircles.getState();
    const names = [a, b].flatMap(book =>
      circlesOfBook(linked, circles, book.id).map(circle => circle.name),
    );
    const pages = mergedPages(a, b, sessions);
    ask({
      title:
        a.totalPages === b.totalPages
          ? 'Merge the two copies?'
          : 'Are these the same book?',
      message: [
        a.totalPages === b.totalPages
          ? null
          : `“${a.title}” by ${a.author}: one copy has ${pagesOf(
              a,
            )}, the other ${pagesOf(b)}. Merged, it has ${pages}.`,
        'Merging keeps the sessions, dates, words, quotes and covers of both in one book. It can’t be undone.',
        names.length > 0
          ? `The sessions from both go to ${names.join(
              ' and ',
            )}, without your notes.`
          : null,
      ]
        .filter(Boolean)
        .join('\n\n'),
      action: { title: 'Merge', onPress: askAnswers },
      more: [
        {
          title: 'Keep Both',
          onPress: () => {
            useDoubles
              .getState()
              .keepBoth(a.id, b.id)
              .catch(error => console.warn('[doubles]', error));
          },
        },
      ],
      // The rating's sheet opens after this one has closed.
      afterClose: true,
    });
  }

  return (
    <>
      <Group footer={failed ? FAILED : null} footerTone="danger">
        <Row
          title={`“${a.title}” is on your shelf twice`}
          subtitle={busy ? 'Merging…' : 'Merge the two copies'}
          chevron
          onPress={busy ? undefined : open}
        />
      </Group>
      {sheet}
    </>
  );
}
