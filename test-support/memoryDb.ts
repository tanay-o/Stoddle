// SPDX-License-Identifier: AGPL-3.0-or-later
import { migrate } from '../src/data/schema';
import type { Db, Row, SqlValue } from '../src/data/schema';

/** The real SQL engine, in memory, behind the app's Db interface. */
export function memoryDb(): Db {
  const { DatabaseSync } = require('node:sqlite');
  return onDatabase(new DatabaseSync(':memory:'));
}

/** A `node:sqlite` database as the app's Db. */
export function onDatabase(sqlite: any): Db {
  return {
    async execute(sql: string, params: SqlValue[] = []) {
      const statement = sqlite.prepare(sql);
      if (statement.columns().length > 0) return { rows: statement.all(...params) as Row[] };
      statement.run(...params);
      return { rows: [] };
    },
  };
}

export async function migratedMemoryDb(): Promise<Db> {
  const db = memoryDb();
  await migrate(db);
  return db;
}
