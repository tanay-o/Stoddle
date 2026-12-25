// SPDX-License-Identifier: AGPL-3.0-or-later
import { migration043 } from '../../src/data/migrations/043_stoddle_picks';
import { kvGet, kvSet } from '../../src/data/kv';
import { saveIncomingChat } from '../../src/data/messages';
import { listCircleIds } from '../../src/data/circles';
import { migrate, wipeDb } from '../../src/data/schema';
import { memoryDb, migratedMemoryDb } from '../../test-support/memoryDb';

const chat = { messageId: 'm1', circle: 'r1', sender: 'off1a', body: 'hi', ts: 5, lamport: null };

test('migrate creates the tables and can run twice', async () => {
  const db = memoryDb();
  await migrate(db);
  await migrate(db);
  const { rows } = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  expect(rows.map(row => row.name)).toEqual(
    expect.arrayContaining([
      'messages',
      'rooms',
      'kv',
      'outbound_ids',
      'pending_invites',
      'book_reads',
      'circle_covers',
      'chat_reads',
    ]),
  );
});

test('kv round-trips and overwrites', async () => {
  const db = await migratedMemoryDb();
  expect(await kvGet(db, 'k')).toBeNull();
  await kvSet(db, 'k', 'one');
  await kvSet(db, 'k', 'two');
  expect(await kvGet(db, 'k')).toBe('two');
});

test('a duplicate message id is stored once', async () => {
  const db = await migratedMemoryDb();
  expect(await saveIncomingChat(db, chat)).toBe(true);
  expect(await saveIncomingChat(db, chat)).toBe(false);
  const { rows } = await db.execute('SELECT id FROM messages');
  expect(rows).toHaveLength(1);
});

test('listCircleIds reads the rooms table', async () => {
  const db = await migratedMemoryDb();
  await db.execute("INSERT INTO rooms (id, name) VALUES ('r1', 'One')");
  expect(await listCircleIds(db)).toEqual(['r1']);
});

test('wipeDb empties everything but keeps the schema', async () => {
  const db = await migratedMemoryDb();
  await kvSet(db, 'k', 'v');
  await saveIncomingChat(db, chat);
  await db.execute(
    "INSERT INTO profiles (id, label, name, handle, colour, position, created_at) VALUES ('p1', 'Personal', 'Ada', 'ada', 'buckram', 0, 1)",
  );
  await db.execute(
    "INSERT INTO profile_versions (profile_id, name, colour, until) VALUES ('p1', 'Old Ada', 'moss', 2)",
  );
  await db.execute(
    "INSERT INTO friends (address, profile_id, days, since, lapses_at, last_reviewed, state) VALUES ('off1b', 'p1', 30, 1, 99, 1, 'active')",
  );
  await wipeDb(db);
  expect(await kvGet(db, 'k')).toBeNull();
  expect((await db.execute('SELECT id FROM messages')).rows).toHaveLength(0);
  expect((await db.execute('SELECT id FROM profiles')).rows).toHaveLength(0);
  expect((await db.execute('SELECT profile_id FROM profile_versions')).rows).toHaveLength(0);
  expect((await db.execute('SELECT address FROM friends')).rows).toHaveLength(0);
});

test('wipeDb leaves no row in any table there is', async () => {
  const db = await migratedMemoryDb();
  const { rows } = await db.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  const tables = rows.map(row => String(row.name));
  for (const table of tables) {
    const columns = (await db.execute(`PRAGMA table_info(${table})`)).rows;
    await db.execute(
      `INSERT INTO ${table} (${columns.map(c => c.name).join(', ')})
       VALUES (${columns.map(() => '1').join(', ')})`,
    );
  }
  await wipeDb(db);
  const left: string[] = [];
  for (const table of tables)
    if ((await db.execute(`SELECT 1 FROM ${table}`)).rows.length > 0) left.push(table);
  expect(left).toEqual([]);
});

test('migration 012 adds the Bloom ledger and the profile fields on people', async () => {
  const db = await migratedMemoryDb();
  const tables = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  expect(tables.rows.map(r => r.name)).toContain('bloom_ledger');
  const cols = await db.execute('PRAGMA table_info(people)');
  expect(cols.rows.map(r => r.name)).toEqual(
    expect.arrayContaining(['symbol', 'colour', 'about']),
  );
});

test('migration 043 marks the picks a phone already has, and no other book', async () => {
  const db = await migratedMemoryDb();
  await db.execute('ALTER TABLE books DROP COLUMN stoddle');
  for (const [id, pick] of [
    ['pick', 1],
    ['own', 0],
  ])
    await db.execute(
      `INSERT INTO books (id, title, author, total_pages, status, added_at, pick, owned)
       VALUES (?, ?, 'a', 1, 'want', 1, ?, 1)`,
      [id, id, pick],
    );
  for (const sql of migration043) await db.execute(sql);
  const { rows } = await db.execute(
    'SELECT id, stoddle, owned FROM books ORDER BY id',
  );
  expect(rows).toEqual([
    { id: 'own', stoddle: null, owned: 1 },
    { id: 'pick', stoddle: 'spread', owned: 0 },
  ]);
});
