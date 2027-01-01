// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book being suggested, at the top of the form (F18, user-approved pictures 2026-12-30): the
 * reader's own copy in 3D, to grab and turn, or its flat cover when they don't own it.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { getCopy } from '../../data/bookCopies';
import { bindingForTitle } from '../../domain/bindings';
import type { BookCopy } from '../../domain/bookCopy';
import { useLibrary } from '../../stores/library';
import { usePrintedSize } from '../../stores/printedSizes';
import { services } from '../../stores/services';
import { Book3D } from '../../ui/Book3D';
import { BookCover } from '../../ui/BookCover';
import { makeStyles, spacing } from '../../ui/theme';

/** The reader's own copy of a shelf book, or null when it isn't theirs to share. */
export function useOwnCopy(bookId: string | null): BookCopy | null {
  const own = useLibrary(s => {
    const book = s.books.find(b => b.id === bookId);
    return Boolean(book?.owned && !book.borrowed && !book.stoddle);
  });
  const [copy, setCopy] = useState<BookCopy | null>(null);
  useEffect(() => {
    let live = true;
    setCopy(null);
    if (own && bookId)
      services()
        .db.then(db => getCopy(db, bookId))
        .then(found => {
          if (live) setCopy(found);
        })
        .catch(error => console.warn('[suggest] copy', error));
    return () => {
      live = false;
    };
  }, [own, bookId]);
  return copy;
}

export function SuggestedLook({
  bookId,
  copy,
}: {
  bookId: string;
  copy: BookCopy | null;
}) {
  const styles = useStyles();
  const book = useLibrary(s => s.books.find(b => b.id === bookId));
  const cover = useLibrary(s => s.covers[bookId]);
  const printed = usePrintedSize(bookId);
  if (!book) return null;
  const flat = (
    <BookCover
      size="large"
      printed={printed}
      binding={book.binding ?? bindingForTitle(book.title)}
      title={book.title}
      image={copy?.front ?? cover}
    />
  );
  return (
    <View style={styles.look}>
      {copy?.front ? (
        <>
          <Book3D
            title={book.title}
            author={book.author}
            front={copy.front}
            spine={copy.spine}
            back={copy.back}
            pages={book.totalPages}
            printed={printed}
            condition={copy.condition}
            seed={book.id}
            onCover={() => {}}
          >
            {flat}
          </Book3D>
          <Text style={styles.hint}>Drag to turn it</Text>
        </>
      ) : (
        flat
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  look: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  hint: { ...type.footnote, color: colors.faded },
}));
