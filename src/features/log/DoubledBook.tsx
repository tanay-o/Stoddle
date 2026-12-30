// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * "“Dune” is on your shelf twice" (1.1): one row under Reading now while a book is there twice,
 * one double at a time. Its sheet says what merging keeps, and nothing is merged without a tap.
 */
import React, { useEffect, useMemo, useState } from 'react';

import { doubledBooks } from '../../domain/circleBooks';
import { titleBy } from '../../domain/library';
import type { LibraryBook } from '../../domain/library';
import { mergedPages } from '../../domain/mergeBooks';
import { useCircles } from '../../stores/circles';
import { onLoanIds, useDoubles } from '../../stores/doubles';
import { useLibrary } from '../../stores/library';
import { useLoans } from '../../stores/loans';
import { Group, Row } from '../../ui/Group';
import { useConfirm } from '../../ui/useConfirm';
import { circlesOfBook } from './bookCircles';

const FAILED = "Joining the two copies didn't work. Both are still here.";

const pagesOf = (book: LibraryBook) =>
  book.totalPages > 0 ? `${book.totalPages} pages` : 'no page count';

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

  async function merge() {
    setBusy(true);
    setFailed(false);
    try {
      await useDoubles.getState().merge(a.id, b.id);
    } catch (error) {
      console.warn('[doubles]', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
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
          ? 'Join the two copies?'
          : 'Are these the same book?',
      message: [
        a.totalPages === b.totalPages
          ? null
          : `${titleBy(a)}: one copy has ${pagesOf(
              a,
            )}, the other ${pagesOf(b)}. Joined, it has ${pages}.`,
        "One book stays, with everything from both, ratings and reviews too. This can't be undone.",
        names.length > 0
          ? `${names.join(
              ' and ',
            )} will see the sessions from both, without your notes.`
          : null,
      ]
        .filter(Boolean)
        .join('\n\n'),
      action: {
        title: 'Join',
        onPress: () => {
          merge().catch(() => {});
        },
      },
      more: [
        {
          title: 'Keep both',
          onPress: () => {
            useDoubles
              .getState()
              .keepBoth(a.id, b.id)
              .catch(error => console.warn('[doubles]', error));
          },
        },
      ],
    });
  }

  return (
    <>
      <Group footer={failed ? FAILED : null} footerTone="danger">
        <Row
          title={`“${a.title}” is on your shelf twice`}
          subtitle={busy ? 'Joining…' : 'Join the two copies'}
          chevron
          onPress={busy ? undefined : open}
        />
      </Group>
      {sheet}
    </>
  );
}
