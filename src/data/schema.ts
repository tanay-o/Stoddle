// SPDX-License-Identifier: AGPL-3.0-or-later
import { migration001 } from './migrations/001_initial';
import { migration002 } from './migrations/002_chat_delivery';
import { migration003 } from './migrations/003_library';
import { migration004 } from './migrations/004_book_covers';
import { migration005 } from './migrations/005_piles';
import { migration006 } from './migrations/006_read_stops';
import { migration007 } from './migrations/007_chat_reads';
import { migration008 } from './migrations/008_book_details';
import { migration009 } from './migrations/009_people';
import { migration010 } from './migrations/010_unlocks';
import { migration011 } from './migrations/011_edition_facts';
import { migration012 } from './migrations/012_bloom';
import { migration013 } from './migrations/013_lists';
import { migration014 } from './migrations/014_direct';
import { migration015 } from './migrations/015_profiles';
import { migration016 } from './migrations/016_owned';
import { migration017 } from './migrations/017_circle_shared';
import { migration018 } from './migrations/018_nearby_names';
import { migration019 } from './migrations/019_notice_seen';
import { migration020 } from './migrations/020_book_words';
import { migration021 } from './migrations/021_loans';
import { migration022 } from './migrations/022_picks';
import { migration023 } from './migrations/023_covers_removed';
import { migration024 } from './migrations/024_circle_cover_hash';
import { migration025 } from './migrations/025_circle_requests';
import { migration026 } from './migrations/026_circle_mirror';
import { migration027 } from './migrations/027_ol_work';
import { migration028 } from './migrations/028_covers_never_removed';
import { migration029 } from './migrations/029_edition_images';
import { migration030 } from './migrations/030_page_set';
import { migration031 } from './migrations/031_book_quotes';
import { migration032 } from './migrations/032_no_profile_photos';
import { migration033 } from './migrations/033_book_copies';
import { migration034 } from './migrations/034_book_pages';
import { migration035 } from './migrations/035_book_picks';
import { migration036 } from './migrations/036_page_drawing';
import { migration037 } from './migrations/037_loan_files';
import { migration038 } from './migrations/038_borrowed_books';
import { migration039 } from './migrations/039_loan_page_hidden';
import { migration040 } from './migrations/040_loan_pages_back';
import { migration041 } from './migrations/041_drafts';
import { migration042 } from './migrations/042_joined_copies';
import { migration043 } from './migrations/043_stoddle_picks';
import { migration044 } from './migrations/044_loan_sizes';
import { migration045 } from './migrations/045_edition_facts';
import { migration046 } from './migrations/046_circle_photos';

export type SqlValue = string | number | null;
export type Row = Record<string, unknown>;

export interface Db {
  execute(sql: string, params?: SqlValue[]): Promise<{ rows: Row[] }>;
}

// Append only. Never edit a migration that has shipped.
const MIGRATIONS: string[][] = [
  migration001,
  migration002,
  migration003,
  migration004,
  migration005,
  migration006,
  migration007,
  migration008,
  migration009,
  migration010,
  migration011,
  migration012,
  migration013,
  migration014,
  migration015,
  migration016,
  migration017,
  migration018,
  migration019,
  migration020,
  migration021,
  migration022,
  migration023,
  migration024,
  migration025,
  migration026,
  migration027,
  migration028,
  migration029,
  migration030,
  migration031,
  migration032,
  migration033,
  migration034,
  migration035,
  migration036,
  migration037,
  migration038,
  migration039,
  migration040,
  migration041,
  migration042,
  migration043,
  migration044,
  migration045,
  migration046,
];

/** Brings the database up to date, or only up to version `upTo` (tests of a later migration). */
export async function migrate(
  db: Db,
  upTo: number = MIGRATIONS.length,
): Promise<void> {
  const { rows } = await db.execute('PRAGMA user_version');
  const current = Number(rows[0]?.user_version ?? 0);
  for (let version = current; version < upTo; version++) {
    for (const statement of MIGRATIONS[version]) await db.execute(statement);
    await db.execute(`PRAGMA user_version = ${version + 1}`);
  }
}

/** Empties every table, for Reset this phone. A new table goes in this list; a test checks. */
export async function wipeDb(db: Db): Promise<void> {
  for (const table of [
    'messages',
    'rooms',
    'kv',
    'outbound_ids',
    'pending_invites',
    'books',
    'book_sessions',
    'book_links',
    'book_covers',
    'book_reads',
    'circle_covers',
    'circle_photos',
    'chat_reads',
    'book_details',
    'sharp_fronts',
    'people',
    'book_editions',
    'cover_unlocks',
    'unlock_tokens',
    'bloom_ledger',
    'lists',
    'list_books',
    'direct_reads',
    'blocked_peers',
    'profiles',
    'profile_versions',
    'friends',
    'circle_shared',
    'notice_seen',
    'book_words',
    'book_quotes',
    'pick_covers',
    'edition_images',
    'covers_removed',
    'circle_mirror',
    'circle_requests',
    'loans',
    'book_copies',
    'book_pages',
    'book_picks',
    'loan_files',
  ]) {
    await db.execute(`DELETE FROM ${table}`);
  }
}
