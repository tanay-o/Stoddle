// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BookDraft, ScannedBook } from './LogNavigator';

/** Where a scan leads: the book's own page, or the form while its title or author is missing. */
export function afterScan(
  draft: BookDraft,
):
  | { screen: 'ScannedBook'; params: ScannedBook }
  | { screen: 'AddBook'; params: BookDraft } {
  const { isbn, title, author = '', totalPages = 0 } = draft;
  return isbn && title && (author || draft.checked)
    ? {
        screen: 'ScannedBook',
        params: {
          isbn,
          title,
          author,
          totalPages,
          ...(draft.cover ? { cover: draft.cover } : {}),
          ...(draft.front ? { front: draft.front } : {}),
          ...(draft.lookedUp ? { lookedUp: true } : {}),
          ...(draft.lastShelf ? { lastShelf: draft.lastShelf } : {}),
        },
      }
    : { screen: 'AddBook', params: draft };
}
