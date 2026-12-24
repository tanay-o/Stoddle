// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2 (F27): your copy of an owned book, apart from the cover the book wears. The app never wrote
 * down which cover was the real copy's, so a book already owned gets the best guess: the cover it
 * wears, unless that is an unlocked edition; then the earliest cover kept as its own; else the
 * edition after all. The reader corrects it by photographing the copy.
 */
export const migration033: string[] = [
  `CREATE TABLE book_copies (
     book_id TEXT PRIMARY KEY,
     front TEXT,
     front_source TEXT NOT NULL DEFAULT 'guess',
     spine TEXT,
     back TEXT,
     came_from TEXT,
     condition TEXT,
     updated_at INTEGER NOT NULL
   )`,
  `INSERT INTO book_copies (book_id, front, updated_at)
   SELECT b.id, CASE
     WHEN NOT EXISTS (SELECT 1 FROM cover_unlocks u
                      WHERE u.book_id = b.id AND u.cover_id IS NOT NULL AND u.image = c.image)
       THEN c.image
     ELSE COALESCE((SELECT u.image FROM cover_unlocks u
                    WHERE u.book_id = b.id AND u.cover_id IS NULL
                    ORDER BY u.unlocked_at, u.rowid LIMIT 1), c.image) END, 0
   FROM books b JOIN book_covers c ON c.book_id = b.id
   WHERE b.owned = 1`,
];
