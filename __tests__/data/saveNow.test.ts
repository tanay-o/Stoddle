// SPDX-License-Identifier: AGPL-3.0-or-later
/** The one save that doesn't wait, against a real SQL engine standing in for the native one. */
import { kvGet } from '../../src/data/kv';
import { openDb, saveNow } from '../../src/data/db';

jest.mock('@op-engineering/op-sqlite', () => ({
  IOS_LIBRARY_PATH: '/Library',
  open: () => {
    const { DatabaseSync } = require('node:sqlite');
    const { onDatabase } = require('../../test-support/memoryDb');
    const sqlite = new DatabaseSync(':memory:');
    return {
      ...onDatabase(sqlite),
      executeSync: (sql: string, params: string[]) =>
        sqlite.prepare(sql).run(...params),
    };
  },
}));

test('it throws before the database is open, then saves and replaces', async () => {
  expect(() => saveNow('k', 'v')).toThrow();
  const db = await openDb();
  saveNow('k', 'one');
  saveNow('k', 'two');
  expect(await kvGet(db, 'k')).toBe('two');
});
