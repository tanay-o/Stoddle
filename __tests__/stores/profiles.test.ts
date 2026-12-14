// SPDX-License-Identifier: AGPL-3.0-or-later
import { addCircle } from '../../src/data/circles';
import { listFriends, upsertFriend } from '../../src/data/friends';
import { circleProfile, listVersions } from '../../src/data/profiles';
import type { Db } from '../../src/data/schema';
import { memberDocName } from '../../src/domain/docs';
import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useIdentity } from '../../src/stores/identity';
import {
  chooseCircleProfile,
  deleteProfile,
  saveProfile,
} from '../../src/stores/profileSync';
import { circlesUsing, useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let mesh: FakeMeshService;
const profiles = () => useProfiles.getState();
const initialIdentity = useIdentity.getState();

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  profiles().reset();
  await useIdentity.getState().bootstrap();
  await useIdentity.getState().completeOnboarding({
    ...emptyDraft('Ana'),
    genres: ['Fantasy'],
    interests: ['Gym'],
  });
});

async function circle(): Promise<string> {
  const id = await mesh.createCircle('Sunday');
  await addCircle(db, id, 'Sunday', 1);
  return id;
}

const read = async (id: string, key: string) =>
  mesh.mapGet(id, memberDocName('off1me'), 'profile', key);

test('onboarding makes Personal and the identity shows it', () => {
  expect(profiles().profiles).toHaveLength(1);
  expect(profiles().active()).toMatchObject({ label: 'Personal', name: 'Ana', handle: 'ana' });
  expect(useIdentity.getState().name).toBe('Ana');
});

test('add returns null at five', async () => {
  for (const label of ['Work', 'Gym', 'Climbing', 'Music'])
    expect(await profiles().add(label)).not.toBeNull();
  expect(await profiles().add('Sixth')).toBeNull();
  const colours = profiles().profiles.map(p => p.colour);
  expect(new Set(colours).size).toBe(5);
  const handles = profiles().profiles.map(p => p.handle);
  expect(new Set(handles).size).toBe(5);
});

test('renaming adds a past version', async () => {
  const id = profiles().profiles[0].id;
  await saveProfile(id, { name: 'Annie' });
  const versions = await listVersions(db, id);
  expect(versions).toHaveLength(1);
  expect(versions[0]).toMatchObject({ name: 'Ana', shown: false });
  expect(useIdentity.getState().name).toBe('Annie');
});

test('a circle with no choice uses the first profile, and its card goes in the member doc', async () => {
  const id = await circle();
  await chooseCircleProfile(id, profiles().profiles[0].id);
  expect(await read(id, 'handle')).toEqual({ kind: 'text', value: 'ana' });
  expect(await read(id, 'genres')).toEqual({ kind: 'text', value: '["Fantasy"]' });
});

test('choosing a profile for a circle writes that profile', async () => {
  const id = await circle();
  const gym = (await profiles().add('Gym'))!;
  await saveProfile(gym, { name: 'Ana G', genres: ['Science'] });
  await chooseCircleProfile(id, gym);
  expect(await circleProfile(db, id)).toBe(gym);
  expect(await read(id, 'name')).toEqual({ kind: 'text', value: 'Ana G' });
  expect(await read(id, 'genres')).toEqual({ kind: 'text', value: '["Science"]' });
});

test('switching a field off empties it in the circles that see the profile', async () => {
  const id = await circle();
  const first = profiles().profiles[0];
  await chooseCircleProfile(id, first.id);
  await saveProfile(first.id, { shares: { ...first.shares, genres: false } });
  expect(await read(id, 'genres')).toEqual({ kind: 'text', value: '[]' });
});

test('deleting a profile moves its circles and friends to Personal', async () => {
  const id = await circle();
  const gym = (await profiles().add('Gym'))!;
  await chooseCircleProfile(id, gym);
  await upsertFriend(db, {
    address: 'off1bo', profileId: gym, days: 30, since: 1, lapsesAt: 2,
    lastReviewed: 1, state: 'active', card: null,
  });
  await profiles().setActive(gym);
  expect(await deleteProfile(gym)).toBe(true);
  const first = profiles().profiles[0].id;
  expect(await circleProfile(db, id)).toBe(first);
  expect((await listFriends(db))[0].profileId).toBe(first);
  expect(profiles().activeId).toBe(first);
  expect(await read(id, 'handle')).toEqual({ kind: 'text', value: 'ana' });
});

test('the first profile cannot be deleted', async () => {
  expect(await deleteProfile(profiles().profiles[0].id)).toBe(false);
  expect(profiles().profiles).toHaveLength(1);
});

test('a used colour cannot be taken by another profile', async () => {
  const gym = (await profiles().add('Gym'))!;
  const firstColour = profiles().profiles[0].colour;
  await saveProfile(gym, { colour: firstColour });
  expect(profiles().profiles.find(p => p.id === gym)?.colour).not.toBe(firstColour);
});

test('a new circle sees the active profile', async () => {
  const { useCircles } = require('../../src/stores/circles');
  const gym = (await profiles().add('Gym'))!;
  await profiles().setActive(gym);
  const result = await useCircles.getState().createCircle({
    name: 'Gym books', title: 'Dune', author: 'Frank Herbert', totalPages: 600,
    startDate: '2026-11-01', targetFinish: '2026-12-31',
  });
  expect(result.ok).toBe(true);
  expect(await circleProfile(db, result.id)).toBe(gym);
});

describe('making a profile the main one', () => {
  const ids = () => profiles().profiles.map(p => p.id);

  test('it goes first, you are on it, and only it can no longer be deleted', async () => {
    const old = ids()[0];
    const id = (await profiles().add('Work'))!;
    await profiles().setMain(id);
    expect(ids()).toEqual([id, old]);
    expect(profiles().activeId).toBe(id);
    expect(useIdentity.getState().name).toBe('Ana');
    expect(await profiles().remove(id)).toBe(false);
    expect(await deleteProfile(old)).toBe(true);
    expect(ids()).toEqual([id]);
  });

  test('every circle keeps seeing the profile it saw, chosen or not', async () => {
    const old = ids()[0];
    const id = (await profiles().add('Work'))!;
    const unchosen = await circle();
    const chosen = await circle();
    await profiles().setCircle(chosen, id);
    await profiles().setMain(id);
    expect(await circlesUsing(old)).toEqual([unchosen]);
    expect(await circlesUsing(id)).toEqual([chosen]);
    expect((await profiles().forCircle(unchosen))!.id).toBe(old);
  });

  test('another profile with the same private name gets a number', async () => {
    const id = (await profiles().add('Spare'))!;
    await profiles().update(id, { label: 'personal' });
    await profiles().setMain(id);
    expect(profiles().profiles.map(p => p.label)).toEqual([
      'personal',
      'Personal 2',
    ]);
  });

  test('an unknown profile changes nothing', async () => {
    const before = ids();
    await profiles().add('Work');
    const active = profiles().activeId;
    await profiles().setMain('nobody');
    expect(ids()[0]).toBe(before[0]);
    expect(profiles().activeId).toBe(active);
  });
});
