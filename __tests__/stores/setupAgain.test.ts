// SPDX-License-Identifier: AGPL-3.0-or-later
import { KV_DISPLAY_NAME, kvGet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { emptyDraft, MAX_PROFILES } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useIdentity } from '../../src/stores/identity';
import { useProfiles } from '../../src/stores/profiles';
import { draftForAgain, saveAgain } from '../../src/stores/saveAgain';
import { configureServices } from '../../src/stores/services';
import {
  KV_SETUP_SEEN,
  invitationDue,
  useSetupAgain,
} from '../../src/stores/setupAgain';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
const identity = useIdentity.getState();
const again = useSetupAgain.getState();
const profiles = () => useProfiles.getState();

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useIdentity.setState(identity, true);
  useSetupAgain.setState(again, true);
  profiles().reset();
  await useIdentity.getState().completeOnboarding({
    ...emptyDraft('Ada'),
    about: 'Slow reader',
    genres: ['Classics', 'Poetry'],
    interests: ['Music'],
    formats: ['print'],
    pace: 'slow' as never,
    languages: ['English'],
    favourites: [{ title: 'Emma', author: 'Jane Austen' }],
  });
});

test('a phone set up with this setup is never invited', async () => {
  await useSetupAgain.getState().load();
  expect(invitationDue(useSetupAgain.getState())).toBe(false);
});

test('a phone set up before is invited until it answers, and once only', async () => {
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_SETUP_SEEN]);
  expect(invitationDue({ ...again, loaded: false })).toBe(false);
  await useSetupAgain.getState().load();
  expect(invitationDue(useSetupAgain.getState())).toBe(true);
  await useSetupAgain.getState().handled();
  await useSetupAgain.getState().load();
  expect(invitationDue(useSetupAgain.getState())).toBe(false);
});

test('leaving midway changes nothing about the profile', () => {
  const before = profiles().active();
  useSetupAgain.getState().begin('keep');
  const draft = draftForAgain('keep');
  draft.name = 'Someone else';
  draft.shares.genres = false;
  useSetupAgain.getState().leave();
  expect(profiles().active()).toEqual(before);
});

test('keeping the profile keeps what setup no longer asks for', async () => {
  const before = profiles().active()!;
  const draft = {
    ...draftForAgain('keep'),
    name: 'Ada L',
    genres: ['Horror', 'Science'],
  };
  await expect(saveAgain('keep', draft)).resolves.toBe(true);
  expect(profiles().profiles).toHaveLength(1);
  expect(profiles().active()).toEqual({
    ...before,
    name: 'Ada L',
    genres: ['Horror', 'Science'],
  });
  expect(await kvGet(db, KV_DISPLAY_NAME)).toBe('Ada L');
});

test('a new profile goes beside the old one, which stays as it was', async () => {
  const before = profiles().active()!;
  const draft = { ...emptyDraft('Ada'), colour: before.colour };
  await expect(saveAgain('new', draft)).resolves.toBe(true);
  const [first, second] = profiles().profiles;
  expect(first).toEqual(before);
  expect(profiles().active()?.id).toBe(second.id);
  expect(second.label).not.toBe(first.label);
  expect(second.handle).not.toBe(first.handle);
  expect(second.colour).not.toBe(first.colour);
});

test('a sixth profile and an empty name change nothing', async () => {
  for (let i = 1; i < MAX_PROFILES; i++)
    await saveAgain('new', emptyDraft(`Ada ${i}`));
  const before = profiles().profiles;
  expect(before).toHaveLength(MAX_PROFILES);
  await expect(saveAgain('new', emptyDraft('Ada Six'))).resolves.toBe(false);
  await expect(
    saveAgain('keep', { ...draftForAgain('keep'), name: ' ' }),
  ).resolves.toBe(false);
  expect(profiles().profiles).toEqual(before);
});

test('saving setup leaves the reader on its last page until they enter', async () => {
  useIdentity.setState({ phase: 'onboarding', onboardedThisLaunch: false });
  await expect(useIdentity.getState().saveSetup('Ada')).resolves.toBe(true);
  expect(useIdentity.getState().phase).toBe('onboarding');
  useIdentity.getState().enterApp();
  expect(useIdentity.getState()).toMatchObject({
    phase: 'ready',
    onboardedThisLaunch: true,
  });
});
