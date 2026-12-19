// SPDX-License-Identifier: AGPL-3.0-or-later
import { addCircle } from '../../src/data/circles';
import { deleteFriend, listFriends, upsertFriend } from '../../src/data/friends';
import { KV_DISPLAY_NAME, kvGet, kvSet } from '../../src/data/kv';
import {
  activeProfileId,
  addVersion,
  circleProfile,
  deleteProfile,
  insertProfile,
  listProfiles,
  listVersions,
  migrateKvProfile,
  moveProfileUses,
  setActiveProfileId,
  setCircleProfile,
  setVersionShown,
  updateProfile,
} from '../../src/data/profiles';
import type { Friend } from '../../src/domain/friends';
import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import { migrate } from '../../src/data/schema';
import { memoryDb, migratedMemoryDb } from '../../test-support/memoryDb';

const profile = (id: string, patch: Partial<ReaderProfile> = {}): ReaderProfile => ({
  id,
  label: id === 'p1' ? 'Personal' : 'Gym',
  name: 'Ana',
  handle: id === 'p1' ? 'ana' : 'ana_gym',
  about: '',
  picture: 'initials',
  symbol: null,
  colour: id === 'p1' ? 'plum' : 'moss',
  genres: ['Fantasy'],
  formats: ['audio'],
  pace: 'many',
  languages: ['English'],
  interests: ['Gym'],
  favourites: [{ title: 'Piranesi', author: 'Susanna Clarke' }],
  shares: { ...DEFAULT_SHARES, about: false },
  createdAt: 5,
  ...patch,
});

const friend = (address: string, profileId: string): Friend => ({
  address,
  profileId,
  days: 30,
  since: 1,
  lapsesAt: 2,
  lastReviewed: 1,
  state: 'active',
  card: null,
});

test('migrates kv profile once', async () => {
  const db = await migratedMemoryDb();
  await kvSet(db, KV_DISPLAY_NAME, 'Ana');
  await kvSet(db, 'profile_about', 'Slow reader');
  await kvSet(db, 'profile_picture', 'symbol');
  await kvSet(db, 'profile_symbol', 'moon');
  await kvSet(db, 'profile_colour', 'plum');
  await addCircle(db, 'c1', 'One', 1);
  await addCircle(db, 'c2', 'Two', 2);

  expect(await migrateKvProfile(db, 100)).toBe(true);
  const [only, ...rest] = await listProfiles(db);
  expect(rest).toEqual([]);
  expect(only).toMatchObject({
    label: 'Personal',
    name: 'Ana',
    handle: 'ana',
    about: 'Slow reader',
    picture: 'symbol',
    symbol: 'moon',
    colour: 'plum',
    createdAt: 100,
  });
  expect(await circleProfile(db, 'c1')).toBe(only.id);
  expect(await circleProfile(db, 'c2')).toBe(only.id);
  expect(await activeProfileId(db)).toBe(only.id);

  expect(await migrateKvProfile(db, 200)).toBe(false);
  expect(await listProfiles(db)).toHaveLength(1);
});

test('an empty phone has nothing to move', async () => {
  const db = await migratedMemoryDb();
  expect(await migrateKvProfile(db, 1)).toBe(false);
  expect(await listProfiles(db)).toEqual([]);
});

test('profiles round-trip, in order', async () => {
  const db = await migratedMemoryDb();
  await insertProfile(db, profile('p1'));
  await insertProfile(db, profile('p2'));
  const [one, two] = await listProfiles(db);
  expect(one).toEqual(profile('p1'));
  expect(two).toEqual(profile('p2'));

  await updateProfile(db, { ...profile('p2'), label: 'Climbing' });
  expect((await listProfiles(db))[1]).toMatchObject({ label: 'Climbing' });

  await deleteProfile(db, 'p2');
  expect(await listProfiles(db)).toHaveLength(1);
});

test('past versions', async () => {
  const db = await migratedMemoryDb();
  await addVersion(db, 'p1', { name: 'Annie', colour: 'moss', until: 10, shown: false });
  await addVersion(db, 'p1', { name: 'A.', colour: 'ochre', until: 20, shown: false });
  await setVersionShown(db, 'p1', 20, true);
  expect(await listVersions(db, 'p1')).toEqual([
    { name: 'A.', colour: 'ochre', until: 20, shown: true },
    { name: 'Annie', colour: 'moss', until: 10, shown: false },
  ]);
});

test('moveProfileUses moves circles and friends', async () => {
  const db = await migratedMemoryDb();
  await addCircle(db, 'c1', 'One', 1);
  await setCircleProfile(db, 'c1', 'p2');
  await upsertFriend(db, friend('off1a', 'p2'));
  await moveProfileUses(db, 'p2', 'p1');
  expect(await circleProfile(db, 'c1')).toBe('p1');
  expect((await listFriends(db))[0].profileId).toBe('p1');
});

test('friends upsert, list and delete', async () => {
  const db = await migratedMemoryDb();
  await upsertFriend(db, friend('off1a', 'p1'));
  await upsertFriend(db, { ...friend('off1a', 'p1'), state: 'lapsed' });
  const card = {
    name: 'Bo', handle: 'bo', symbol: null, colour: null, about: null, genres: ['Poetry'],
    formats: [], pace: null, languages: [], interests: [], favourites: [], pastNames: [],
  };
  await upsertFriend(db, { ...friend('off1b', 'p1'), card });
  const list = await listFriends(db);
  expect(list).toHaveLength(2);
  expect(list.find(f => f.address === 'off1a')?.state).toBe('lapsed');
  expect(list.find(f => f.address === 'off1b')?.card).toEqual(card);
  await deleteFriend(db, 'off1a');
  expect(await listFriends(db)).toHaveLength(1);
});

test('active profile is kept in kv', async () => {
  const db = await migratedMemoryDb();
  expect(await activeProfileId(db)).toBeNull();
  await setActiveProfileId(db, 'p2');
  expect(await activeProfileId(db)).toBe('p2');
});

describe('migration 032: no profile photos (1.1)', () => {
  test('a photo goes back to the emoji, or to initials, and is deleted', async () => {
    const db = memoryDb();
    await migrate(db, 31);
    for (const [id, picture, symbol, photo] of [
      ['with emoji', 'photo', 'moon', 'data:a'],
      ['without', 'photo', null, 'data:b'],
      ['photo not shown', 'symbol', 'tea', 'data:c'],
      ['never had one', 'initials', null, null],
    ])
      await db.execute(
        `INSERT INTO profiles (id, label, name, handle, picture, symbol, colour, photo, position, created_at)
         VALUES (?, ?, 'Ana', ?, ?, ?, 'plum', ?, 0, 1)`,
        [id!, id!, id!, picture!, symbol!, photo!],
      );
    await migrate(db);
    const { rows } = await db.execute('SELECT id, picture, symbol, photo FROM profiles');
    expect(rows.map(r => [r.id, r.picture, r.symbol, r.photo])).toEqual([
      ['with emoji', 'symbol', 'moon', null],
      ['without', 'initials', null, null],
      ['photo not shown', 'symbol', 'tea', null],
      ['never had one', 'initials', null, null],
    ]);
  });

  test.each([
    ['moon', 'symbol'],
    ['', 'initials'],
  ])('the one profile kept before 0.10.0 too (%p)', async (symbol, picture) => {
    const db = memoryDb();
    await migrate(db, 31);
    await kvSet(db, KV_DISPLAY_NAME, 'Ana');
    await kvSet(db, 'profile_picture', 'photo');
    await kvSet(db, 'profile_symbol', symbol);
    await kvSet(db, 'profile_photo', 'data:x');
    await migrate(db);
    expect(await kvGet(db, 'profile_photo')).toBeNull();
    await migrateKvProfile(db, 100);
    expect((await listProfiles(db))[0]).toMatchObject({ name: 'Ana', picture });
  });
});
