// SPDX-License-Identifier: AGPL-3.0-or-later
import { kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { bloomDone } from '../../src/stores/bloomFacts';
import {
  KV_PROFILE_ABOUT,
  KV_PROFILE_PICTURE,
} from '../../src/stores/identity';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
});

test('picture and About count as done only once set', async () => {
  expect(await bloomDone()).toMatchObject({ picture: false, about: false });
  await kvSet(db, KV_PROFILE_PICTURE, 'initials');
  await kvSet(db, KV_PROFILE_ABOUT, '');
  expect(await bloomDone()).toMatchObject({ picture: false, about: false });
  await kvSet(db, KV_PROFILE_PICTURE, 'symbol');
  await kvSet(db, KV_PROFILE_ABOUT, 'Hi');
  expect(await bloomDone()).toMatchObject({ picture: true, about: true });
});
