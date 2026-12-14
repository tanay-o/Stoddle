// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `people` table: who this phone has met, and when. On this phone only. */
import type { Person } from '../domain/people';
import { cleanAbout, parseLook } from '../domain/profile';
import type { ProfileLook } from '../domain/profile';
import type { Db, Row } from './schema';

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

function toPerson(row: Row): Person {
  return {
    address: String(row.address),
    name: row.name === null || row.name === undefined ? null : String(row.name),
    look: parseLook(row.symbol, row.colour),
    about: cleanAbout(row.about),
    firstSeen: Number(row.first_seen),
    lastNear: numberOrNull(row.last_near),
    nearCount: Number(row.near_count ?? 0),
    lastMessage: numberOrNull(row.last_message),
    nearbyName:
      row.nearby_name === null || row.nearby_name === undefined
        ? null
        : String(row.nearby_name),
    nearbyLook:
      row.nearby_name === null || row.nearby_name === undefined
        ? null
        : parseLook(row.nearby_symbol, row.nearby_colour),
  };
}

/** What they said hello with nearby (0.12.0). */
export async function recordHello(
  db: Db,
  address: string,
  name: string,
  look: ProfileLook,
  at: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO people (address, first_seen, nearby_name, nearby_symbol, nearby_colour, nearby_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET nearby_name = excluded.nearby_name,
       nearby_symbol = excluded.nearby_symbol, nearby_colour = excluded.nearby_colour,
       nearby_at = excluded.nearby_at`,
    [address, at, name, look.symbol, look.colour, at],
  );
}

/** Forgets every hello: Visible nearby went off. */
export async function clearHellos(db: Db): Promise<void> {
  await db.execute(
    'UPDATE people SET nearby_name = NULL, nearby_symbol = NULL, nearby_colour = NULL, nearby_at = NULL',
  );
}

export async function listPeople(db: Db): Promise<Person[]> {
  const { rows } = await db.execute('SELECT * FROM people');
  return rows.map(toPerson);
}

/** Their phone came nearby at `at`. */
export async function recordNear(
  db: Db,
  address: string,
  at: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO people (address, first_seen, last_near, near_count) VALUES (?, ?, ?, 1)
     ON CONFLICT(address) DO UPDATE SET last_near = excluded.last_near,
       near_count = people.near_count + 1`,
    [address, at, at],
  );
}

/** Their message reached you at `at`. */
export async function recordMessage(
  db: Db,
  address: string,
  at: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO people (address, first_seen, last_message) VALUES (?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET last_message =
       MAX(COALESCE(people.last_message, 0), excluded.last_message)`,
    [address, at, at],
  );
}

/** Their name, from a circle or a connection request. A name never goes back to none. */
export async function recordName(
  db: Db,
  address: string,
  name: string,
  at: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO people (address, name, first_seen) VALUES (?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET name = excluded.name`,
    [address, name, at],
  );
}

/** Their name, look and About, from their profile doc in a circle. */
export async function recordProfile(
  db: Db,
  address: string,
  name: string,
  look: ProfileLook,
  about: string,
  at: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO people (address, name, symbol, colour, about, first_seen) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET name = excluded.name, symbol = excluded.symbol,
       colour = excluded.colour, about = excluded.about`,
    [address, name, look.symbol, look.colour, about, at],
  );
}

export async function deletePerson(db: Db, address: string): Promise<void> {
  await db.execute('DELETE FROM people WHERE address = ?', [address]);
}

/**
 * Forgets every phone seen nearby: strangers go, and people you know by a name or a message
 * stay without their nearby times.
 */
export async function clearNearby(db: Db): Promise<void> {
  await db.execute(
    'DELETE FROM people WHERE name IS NULL AND last_message IS NULL',
  );
  await db.execute('UPDATE people SET last_near = NULL, near_count = 0');
}

/** Someone in one of your circles, before their name has synced: kept without one. */
export async function recordKnown(
  db: Db,
  address: string,
  at: number,
): Promise<void> {
  await db.execute(
    'INSERT OR IGNORE INTO people (address, first_seen) VALUES (?, ?)',
    [address, at],
  );
}
