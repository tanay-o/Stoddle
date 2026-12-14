// SPDX-License-Identifier: AGPL-3.0-or-later
/** The Bloom ledger on the phone. */
import type { BloomRow } from '../domain/bloom';
import type { Db } from './schema';

/** Adds the rows not yet in the ledger (by key); returns the rows actually added. */
export async function addBloom(db: Db, rows: BloomRow[]): Promise<BloomRow[]> {
  const added: BloomRow[] = [];
  for (const r of rows) {
    const { rows: seen } = await db.execute(
      'SELECT 1 FROM bloom_ledger WHERE key = ?',
      [r.key],
    );
    if (seen.length > 0) continue;
    await db.execute(
      `INSERT OR IGNORE INTO bloom_ledger (key, amount, kind, ref, day, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [r.key, r.amount, r.kind, r.ref, r.day, r.createdAt],
    );
    added.push(r);
  }
  return added;
}

/** The whole ledger, oldest first. */
export async function listBloom(db: Db): Promise<BloomRow[]> {
  const { rows } = await db.execute(
    'SELECT * FROM bloom_ledger ORDER BY created_at, rowid',
  );
  return rows.map(row => ({
    key: String(row.key),
    amount: Number(row.amount),
    kind: String(row.kind) as BloomRow['kind'],
    ref: row.ref === null ? null : String(row.ref),
    day: String(row.day),
    createdAt: Number(row.created_at),
  }));
}
