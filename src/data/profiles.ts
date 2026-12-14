// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `profiles` and `profile_versions` tables, and which profile each circle sees. On this phone only. */
import { ulid } from 'ulid';

import { bindingForSeed, isBindingName } from '../domain/bindings';
import type { BindingName } from '../domain/bindings';
import { cleanAbout, isPictureKind, parseLook } from '../domain/profile';
import {
  DEFAULT_SHARES,
  FIRST_PROFILE_LABEL,
  SHARE_FIELDS,
  freeLabel,
  suggestHandle,
} from '../domain/profiles';
import type { ReaderProfile } from '../domain/profiles';
import type { PastVersion } from '../domain/shareCard';
import { fieldsToCard } from '../domain/shareCard';
import { KV_DISPLAY_NAME, kvGet, kvSet } from './kv';
import type { Db, Row } from './schema';

export const KV_PROFILE_ACTIVE = 'profile_active';

export type StoredProfile = ReaderProfile & { photo: string | null };

function parseObject(text: unknown): Record<string, unknown> {
  if (typeof text !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function toProfile(row: Row): StoredProfile {
  const look = parseLook(row.symbol, row.colour);
  const details = parseObject(row.details);
  // The details are read like a card, so bad or unknown values become empty.
  const card = fieldsToCard({
    genres: JSON.stringify(details.genres ?? []),
    formats: JSON.stringify(details.formats ?? []),
    pace: details.pace ?? '',
    languages: JSON.stringify(details.languages ?? []),
    interests: JSON.stringify(details.interests ?? []),
    favourites: JSON.stringify(details.favourites ?? []),
  });
  const storedShares = parseObject(row.shares);
  const shares = { ...DEFAULT_SHARES };
  for (const field of SHARE_FIELDS)
    if (typeof storedShares[field] === 'boolean')
      shares[field] = storedShares[field] as boolean;
  return {
    id: String(row.id),
    label: String(row.label),
    name: String(row.name),
    handle: String(row.handle),
    about: cleanAbout(row.about),
    picture: isPictureKind(row.picture) ? row.picture : 'initials',
    symbol: look.symbol,
    colour: look.colour ?? bindingForSeed(String(row.name)),
    genres: card.genres,
    formats: card.formats,
    pace: card.pace,
    languages: card.languages,
    interests: card.interests,
    favourites: card.favourites,
    shares,
    createdAt: Number(row.created_at),
    photo: row.photo ? String(row.photo) : null,
  };
}

function detailsOf(p: ReaderProfile): string {
  return JSON.stringify({
    genres: p.genres,
    formats: p.formats,
    pace: p.pace,
    languages: p.languages,
    interests: p.interests,
    favourites: p.favourites,
  });
}

export async function listProfiles(db: Db): Promise<StoredProfile[]> {
  const { rows } = await db.execute(
    'SELECT * FROM profiles ORDER BY position, created_at',
  );
  return rows.map(toProfile);
}

export async function insertProfile(
  db: Db,
  p: ReaderProfile,
  photo: string | null,
): Promise<void> {
  const { rows } = await db.execute(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM profiles',
  );
  await db.execute(
    `INSERT INTO profiles (id, label, name, handle, about, picture, symbol, colour, photo, details,
       shares, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      p.id,
      p.label,
      p.name,
      p.handle,
      p.about,
      p.picture,
      p.symbol,
      p.colour,
      photo,
      detailsOf(p),
      JSON.stringify(p.shares),
      Number(rows[0]?.next ?? 0),
      p.createdAt,
    ],
  );
}

/** Saves every field; the photo only when given (null removes it). */
export async function updateProfile(
  db: Db,
  p: ReaderProfile,
  photo?: string | null,
): Promise<void> {
  await db.execute(
    `UPDATE profiles SET label = ?, name = ?, handle = ?, about = ?, picture = ?, symbol = ?,
       colour = ?, details = ?, shares = ? WHERE id = ?`,
    [
      p.label,
      p.name,
      p.handle,
      p.about,
      p.picture,
      p.symbol,
      p.colour,
      detailsOf(p),
      JSON.stringify(p.shares),
      p.id,
    ],
  );
  if (photo !== undefined)
    await db.execute('UPDATE profiles SET photo = ? WHERE id = ?', [photo, p.id]);
}

export async function deleteProfile(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM profiles WHERE id = ?', [id]);
  await db.execute('DELETE FROM profile_versions WHERE profile_id = ?', [id]);
}

export async function reorderProfiles(db: Db, ids: string[]): Promise<void> {
  for (const [position, id] of ids.entries())
    await db.execute('UPDATE profiles SET position = ? WHERE id = ?', [position, id]);
}

/**
 * Makes a profile the main one: first in the list, so it can't be deleted, and the one you're on.
 * What others see stays: circles that never chose a profile followed the old first one, so they
 * are given it by name. Another profile with the same private label gets a number. The caller
 * wraps it in a transaction.
 */
export async function setMainProfile(db: Db, id: string): Promise<void> {
  const profiles = await listProfiles(db);
  const first = profiles[0];
  const main = profiles.find(p => p.id === id);
  if (!first || !main || first.id === id) return;
  await db.execute('UPDATE rooms SET profile_id = ? WHERE profile_id IS NULL', [
    first.id,
  ]);
  const rest = profiles.filter(p => p.id !== id);
  await reorderProfiles(db, [id, ...rest.map(p => p.id)]);
  const labels = [main.label];
  for (const p of rest) {
    const label = freeLabel(p.label, labels);
    labels.push(label);
    if (label !== p.label)
      await db.execute('UPDATE profiles SET label = ? WHERE id = ?', [
        label,
        p.id,
      ]);
  }
  await setActiveProfileId(db, id);
}

/** Newest first. */
export async function listVersions(db: Db, profileId: string): Promise<PastVersion[]> {
  const { rows } = await db.execute(
    'SELECT * FROM profile_versions WHERE profile_id = ? ORDER BY until DESC',
    [profileId],
  );
  return rows.map(row => ({
    name: String(row.name),
    colour: (isBindingName(row.colour) ? row.colour : 'buckram') as BindingName,
    until: Number(row.until),
    shown: Number(row.shown) === 1,
  }));
}

export async function addVersion(
  db: Db,
  profileId: string,
  v: PastVersion,
): Promise<void> {
  await db.execute(
    'INSERT INTO profile_versions (profile_id, name, colour, until, shown) VALUES (?, ?, ?, ?, ?)',
    [profileId, v.name, v.colour, v.until, v.shown ? 1 : 0],
  );
}

export async function setVersionShown(
  db: Db,
  profileId: string,
  until: number,
  shown: boolean,
): Promise<void> {
  await db.execute(
    'UPDATE profile_versions SET shown = ? WHERE profile_id = ? AND until = ?',
    [shown ? 1 : 0, profileId, until],
  );
}

export async function circleProfile(db: Db, circleId: string): Promise<string | null> {
  const { rows } = await db.execute('SELECT profile_id FROM rooms WHERE id = ?', [
    circleId,
  ]);
  const value = rows[0]?.profile_id;
  return value === null || value === undefined ? null : String(value);
}

export async function setCircleProfile(
  db: Db,
  circleId: string,
  profileId: string,
): Promise<void> {
  await db.execute('UPDATE rooms SET profile_id = ? WHERE id = ?', [profileId, circleId]);
}

/** Circle ids that see a profile; circles with no choice see the first profile. */
export async function circlesWithProfile(
  db: Db,
  profileId: string,
  isFirst: boolean,
): Promise<string[]> {
  const { rows } = await db.execute(
    isFirst
      ? 'SELECT id FROM rooms WHERE profile_id = ? OR profile_id IS NULL'
      : 'SELECT id FROM rooms WHERE profile_id = ?',
    [profileId],
  );
  return rows.map(row => String(row.id));
}

/** Circles and friends that saw `fromId` now see `toId`. */
export async function moveProfileUses(
  db: Db,
  fromId: string,
  toId: string,
): Promise<void> {
  await db.execute('UPDATE rooms SET profile_id = ? WHERE profile_id = ?', [toId, fromId]);
  await db.execute('UPDATE friends SET profile_id = ? WHERE profile_id = ?', [toId, fromId]);
}

export async function activeProfileId(db: Db): Promise<string | null> {
  return kvGet(db, KV_PROFILE_ACTIVE);
}

export async function setActiveProfileId(db: Db, id: string): Promise<void> {
  await kvSet(db, KV_PROFILE_ACTIVE, id);
}

/**
 * Before 0.10.0 the one profile lived in kv. On the first launch after upgrading it becomes the
 * Personal profile, with every value kept, and every circle sees it. The kv rows stay as they were.
 * Resolves true when it moved something.
 */
export async function migrateKvProfile(db: Db, now: number): Promise<boolean> {
  const { rows } = await db.execute('SELECT COUNT(*) AS n FROM profiles');
  if (Number(rows[0]?.n ?? 0) > 0) return false;
  const name = await kvGet(db, KV_DISPLAY_NAME);
  if (name === null) return false;
  const [about, picture, symbol, colour, photo] = await Promise.all([
    kvGet(db, 'profile_about'),
    kvGet(db, 'profile_picture'),
    kvGet(db, 'profile_symbol'),
    kvGet(db, 'profile_colour'),
    kvGet(db, 'profile_photo'),
  ]);
  const look = parseLook(symbol, colour);
  const id = ulid(Date.now(), Math.random);
  await insertProfile(
    db,
    {
      id,
      label: FIRST_PROFILE_LABEL,
      name,
      handle: suggestHandle(name, []),
      about: cleanAbout(about),
      picture: isPictureKind(picture) ? picture : 'initials',
      symbol: look.symbol,
      colour: look.colour ?? bindingForSeed(name),
      genres: [],
      formats: [],
      pace: null,
      languages: [],
      interests: [],
      favourites: [],
      shares: { ...DEFAULT_SHARES },
      createdAt: now,
    },
    photo || null,
  );
  await db.execute('UPDATE rooms SET profile_id = ? WHERE profile_id IS NULL', [id]);
  await setActiveProfileId(db, id);
  return true;
}

