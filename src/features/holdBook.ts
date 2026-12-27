// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Holding the cover of a book on your shelf opens its Edit menu, wherever the cover is (user's
 * decision 2026-12-27). `BookMenuHost` draws the menu over the tabs.
 */
import { useBookMenu } from '../stores/bookMenu';
import { useLibrary } from '../stores/library';
import { holdProps } from '../ui/hold';
import type { HoldProps } from '../ui/hold';

/** Spread on the `Pressable` round a cover. Nothing for a book that isn't on your shelf. */
export function holdBook(bookId: string | null | undefined): HoldProps {
  if (!bookId) return {};
  return holdProps(() => useBookMenu.getState().show(bookId));
}

/** The book on your shelf that you read as a circle's book, or null. */
export const shelfBookOf = (
  circleId: string | null,
  circleBookId: string,
): string | null =>
  useLibrary
    .getState()
    .links.find(l => l.circleId === circleId && l.circleBookId === circleBookId)
    ?.bookId ?? null;
