// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * From your shelf (1.1): pick the library book a circle will read. The choice goes back to the form
 * that asked, which keeps what was typed. Books the circle already reads are left out.
 */
import React, { useMemo } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useLibrary } from '../../stores/library';
import type { CirclesParams } from '../circles/CirclesNavigator';
import { ShelfList } from '../log/ShelfList';

type Props = NativeStackScreenProps<CirclesParams, 'PickShelfBook'>;

export function PickShelfBookScreen({ navigation, route }: Props) {
  const { returnTo, circleId } = route.params;
  const books = useLibrary(s => s.books);
  const links = useLibrary(s => s.links);
  const rows = useMemo(
    () =>
      books
        .filter(
          b =>
            // A Stoddle pick is never shared (1.2).
            !b.stoddle &&
            (!circleId ||
              !links.some(l => l.bookId === b.id && l.circleId === circleId)),
        )
        .sort((a, b) => a.title.localeCompare(b.title))
        .map(book => ({
          book,
          subtitle: book.author,
          onPress: () =>
            navigation.popTo(
              returnTo,
              { shelfBookId: book.id },
              { merge: true },
            ),
        })),
    [books, links, circleId, returnTo, navigation],
  );
  return (
    <ShelfList
      rows={rows}
      emptyText="No other books on your shelf. Go back to type one in."
    />
  );
}
