// SPDX-License-Identifier: AGPL-3.0-or-later
import { Appearance } from 'react-native';

import { listBloom } from '../../src/data/bloom';
import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { DEFAULT_NOTIFICATIONS } from '../../src/domain/notificationPrefs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { useGems } from '../../src/stores/gems';
import { useHello } from '../../src/stores/hello';
import { KV_READING_GOAL } from '../../src/stores/library';
import { useNotificationPrefs } from '../../src/stores/notificationPrefs';
import { usePeople } from '../../src/stores/people';
import { resetSettings } from '../../src/stores/resetSettings';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});

test('every setting goes back to its default', async () => {
  const look = useAppearance.getState();
  await look.choose('dark');
  await look.chooseTheme('lavender');
  await look.setDialIntro(false);
  await look.setHaptics(false);
  await look.setCelebrations(false);
  await look.setInternet('always');
  await look.setOpeningTab('Messages');
  await useHello.getState().setVisible(true);
  await useHello.getState().setProfile('work');
  await usePeople.getState().setRememberNearby(false);
  await useNotificationPrefs.getState().set('messages', false);
  await useNotificationPrefs.getState().set('previews', false);
  await useNotificationPrefs.getState().set('listenInBackground', false);
  await useNotificationPrefs.getState().setReminderTime(60);
  useGems.setState({ prefs: { order: ['me'], hidden: ['circles'] } });

  await resetSettings();

  expect(useAppearance.getState()).toMatchObject({
    choice: 'system',
    theme: 'oldBook',
    dialIntro: true,
    haptics: true,
    celebrations: true,
    internet: 'ask',
    openingTab: 'Log',
  });
  expect(useHello.getState()).toMatchObject({
    visible: false,
    profileId: null,
  });
  expect(usePeople.getState().rememberNearby).toBe(true);
  expect(useNotificationPrefs.getState().choices).toEqual(
    DEFAULT_NOTIFICATIONS,
  );
  expect(useGems.getState().prefs).toEqual({ order: [], hidden: [] });
});

test('your reading stays: the goal, books and blocked people, and no Bloom is earned', async () => {
  await kvSet(db, KV_READING_GOAL, '24');
  await db.execute(
    "INSERT INTO books (id, title, author, total_pages, status, added_at) VALUES ('b1', 'Dune', 'Frank Herbert', 400, 'reading', 1)",
  );
  await db.execute(
    "INSERT INTO blocked_peers (address, blocked_at) VALUES ('off1them', 1)",
  );
  const bloom = await listBloom(db);

  await resetSettings();

  expect(await kvGet(db, KV_READING_GOAL)).toBe('24');
  expect((await db.execute('SELECT id FROM books')).rows).toHaveLength(1);
  expect((await db.execute('SELECT * FROM blocked_peers')).rows).toHaveLength(
    1,
  );
  expect(await listBloom(db)).toEqual(bloom);
});
