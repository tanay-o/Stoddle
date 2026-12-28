// SPDX-License-Identifier: AGPL-3.0-or-later
/** Cover unlocks on the phone: edition lists, unlocked covers, and 1.0.0's unlock tokens. */
import type { BloomRow } from '../domain/bloom';
import type { EditionCover } from '../domain/bookLookup';
import type { MilestoneKey, TokenGrant } from '../domain/unlocks';
import { noteCopyFront } from './bookCopies';
import type { Db } from './schema';

export type Edition = EditionCover;

export interface TokenRow extends TokenGrant {
  earnedAt: number;
  spentAt: number | null;
}

export interface CoverUnlock {
  bookId: string;
  /** Null for "Your cover": the one the book showed before unlocks. */
  coverId: number | null;
  /** The rarity it was opened with before 1.2. Shown nowhere; kept for the export. */
  tier: string | null;
  readNumber: number;
  unlockedAt: number;
  image: string;
}

/** Replaces a book's edition list, in Open Library's order. */
export async function putEditions(
  db: Db,
  bookId: string,
  editions: Edition[],
  now: number,
): Promise<void> {
  await db.execute('BEGIN');
  try {
    await db.execute('DELETE FROM book_editions WHERE book_id = ?', [bookId]);
    for (const [position, e] of editions.entries())
      await db.execute(
        `INSERT OR IGNORE INTO book_editions
           (book_id, edition_key, cover_id, year, position, fetched_at,
            publisher, language, pages, isbn)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          bookId,
          e.editionKey,
          e.coverId,
          e.year,
          position,
          now,
          e.publisher ?? null,
          e.language ?? null,
          e.pages ?? null,
          e.isbn ?? null,
        ],
      );
    await db.execute('COMMIT');
  } catch (error) {
    await db.execute('ROLLBACK');
    throw error;
  }
}

/** Every book's edition list, by book id. */
export async function listEditions(db: Db): Promise<Record<string, Edition[]>> {
  const { rows } = await db.execute(
    `SELECT book_id, edition_key, cover_id, year, publisher, language, pages, isbn
       FROM book_editions ORDER BY book_id, position`,
  );
  const out: Record<string, Edition[]> = {};
  for (const row of rows) {
    const edition: Edition = {
      editionKey: String(row.edition_key),
      coverId: Number(row.cover_id),
      year: row.year === null ? null : Number(row.year),
    };
    if (row.publisher != null) edition.publisher = String(row.publisher);
    if (row.language != null) edition.language = String(row.language);
    if (row.pages != null) edition.pages = Number(row.pages);
    if (row.isbn != null) edition.isbn = String(row.isbn);
    (out[String(row.book_id)] ??= []).push(edition);
  }
  return out;
}

/** 1.0.0's unlock tokens, kept read-only since Bloom replaced them: the move to Bloom reads them. */
export async function listTokens(db: Db): Promise<TokenRow[]> {
  const { rows } = await db.execute(
    'SELECT * FROM unlock_tokens ORDER BY earned_at, book_id, read_number, milestone',
  );
  return rows.map(row => ({
    bookId: String(row.book_id),
    readNumber: Number(row.read_number),
    milestone: String(row.milestone) as MilestoneKey,
    betterOdds: Number(row.better_odds) === 1,
    earnedAt: Number(row.earned_at),
    spentAt: row.spent_at === null ? null : Number(row.spent_at),
  }));
}

export async function listUnlocks(db: Db): Promise<CoverUnlock[]> {
  const { rows } = await db.execute(
    'SELECT * FROM cover_unlocks ORDER BY book_id, unlocked_at',
  );
  return rows.map(row => ({
    bookId: String(row.book_id),
    coverId: row.cover_id === null ? null : Number(row.cover_id),
    tier: row.tier === null ? null : String(row.tier),
    readNumber: Number(row.read_number),
    unlockedAt: Number(row.unlocked_at),
    image: String(row.image),
  }));
}

/** Keeps the cover a book wears as "Your cover" before another goes on, unless it is kept already. */
export async function keepCover(
  db: Db,
  bookId: string,
  image: string,
  now: number,
): Promise<void> {
  const { rows } = await db.execute(
    'SELECT 1 FROM cover_unlocks WHERE book_id = ? AND image = ? LIMIT 1',
    [bookId, image],
  );
  if (rows.length > 0) return;
  await db.execute(
    `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
     VALUES (?, NULL, NULL, 1, ?, ?)`,
    [bookId, now, image],
  );
}

/**
 * Pays for an unlocked cover in Bloom and keeps the cover, in one transaction: both happen or neither.
 * "short" when the balance is below the cost, "taken" when the cover is already unlocked.
 */
export async function spendBloomAndUnlock(
  db: Db,
  u: {
    bookId: string;
    coverId: number;
    readNumber: number;
    image: string;
    cost: BloomRow;
  },
): Promise<'ok' | 'short' | 'taken'> {
  await db.execute('BEGIN');
  try {
    const { rows } = await db.execute(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM bloom_ledger',
    );
    if (Number(rows[0]?.total ?? 0) < -u.cost.amount) {
      await db.execute('ROLLBACK');
      return 'short';
    }
    const taken = await db.execute(
      'SELECT 1 FROM cover_unlocks WHERE book_id = ? AND cover_id = ?',
      [u.bookId, u.coverId],
    );
    if (taken.rows.length > 0) {
      await db.execute('ROLLBACK');
      return 'taken';
    }
    await db.execute(
      `INSERT INTO bloom_ledger (key, amount, kind, ref, day, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        u.cost.key,
        u.cost.amount,
        u.cost.kind,
        u.cost.ref,
        u.cost.day,
        u.cost.createdAt,
      ],
    );
    await db.execute(
      `INSERT INTO cover_unlocks (book_id, cover_id, read_number, unlocked_at, image)
       VALUES (?, ?, ?, ?, ?)`,
      [u.bookId, u.coverId, u.readNumber, u.cost.createdAt, u.image],
    );
    // An unlock asks for a cover: a book on its binding wears this one (2026-12-15). A worn
    // cover stays until the reader picks another.
    await db.execute(
      'INSERT OR IGNORE INTO book_covers (book_id, image) VALUES (?, ?)',
      [u.bookId, u.image],
    );
    await noteCopyFront(db, u.bookId);
    await db.execute('COMMIT');
    return 'ok';
  } catch (error) {
    await db.execute('ROLLBACK');
    throw error;
  }
}

/**
 * The locked edition covers on the phone (2026-12-16): `downloaded` and `missing` by cover id,
 * and by book the downloaded ones that differ from the cover it wears, so opening one always
 * gives something new.
 */
export interface EditionImages {
  downloaded: number[];
  missing: number[];
  ready: Record<string, number[]>;
}

export async function listEditionImages(db: Db): Promise<EditionImages> {
  const all = await db.execute(
    'SELECT cover_id, image IS NOT NULL AS have FROM edition_images',
  );
  const downloaded: number[] = [];
  const missing: number[] = [];
  for (const row of all.rows)
    (Number(row.have) === 1 ? downloaded : missing).push(Number(row.cover_id));
  const { rows } = await db.execute(
    `SELECT e.book_id, e.cover_id FROM book_editions e
     JOIN edition_images i ON i.cover_id = e.cover_id
     LEFT JOIN book_covers c ON c.book_id = e.book_id
     WHERE i.image IS NOT NULL AND (c.image IS NULL OR c.image <> i.image)
     ORDER BY e.book_id, e.position`,
  );
  const ready: Record<string, number[]> = {};
  for (const row of rows)
    (ready[String(row.book_id)] ??= []).push(Number(row.cover_id));
  return { downloaded, missing, ready };
}

/** One downloaded edition cover, or null when the phone doesn't hold it. */
export async function editionImage(
  db: Db,
  coverId: number,
): Promise<string | null> {
  const { rows } = await db.execute(
    'SELECT image FROM edition_images WHERE cover_id = ? AND image IS NOT NULL',
    [coverId],
  );
  return rows[0] ? String(rows[0].image) : null;
}

export async function putEditionImage(
  db: Db,
  coverId: number,
  image: string,
): Promise<void> {
  await db.execute(
    `INSERT INTO edition_images (cover_id, image, missing_at) VALUES (?, ?, NULL)
     ON CONFLICT(cover_id) DO UPDATE SET image = excluded.image, missing_at = NULL`,
    [coverId, image],
  );
}

/** Open Library has no picture for this cover id: it is skipped for the next edition. */
export async function markEditionMissing(
  db: Db,
  coverId: number,
  now: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO edition_images (cover_id, image, missing_at) VALUES (?, NULL, ?)
     ON CONFLICT(cover_id) DO NOTHING`,
    [coverId, now],
  );
}
