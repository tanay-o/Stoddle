// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Db } from '../../src/data/schema';
import { DEFAULT_NOTIFICATIONS } from '../../src/domain/notificationPrefs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useNotificationPrefs } from '../../src/stores/notificationPrefs';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
const prefs = () => useNotificationPrefs.getState();

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  prefs().forget();
});

test('a choice is kept for the next launch', async () => {
  await prefs().set('circleChats', false);
  prefs().forget();
  expect(prefs().choices).toEqual(DEFAULT_NOTIFICATIONS);
  await prefs().load();
  expect(prefs().choices.circleChats).toBe(false);
});

test('restoring the defaults saves them', async () => {
  await prefs().set('messages', false);
  await prefs().restoreDefaults();
  await prefs().load();
  expect(prefs().choices).toEqual(DEFAULT_NOTIFICATIONS);
});
