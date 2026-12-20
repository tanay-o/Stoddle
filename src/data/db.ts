// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';
import { IOS_LIBRARY_PATH, open } from '@op-engineering/op-sqlite';

import { migrate } from './schema';
import type { Db } from './schema';
import { KV_SET_SQL } from './kv';

/** The folder AppDelegate.swift keeps out of iCloud and computer backups. Must match `LocalStorage.folderName`. */
export const IOS_FOLDER = 'Stoddle';

/** Where the database lives: on iOS a backup-excluded folder; on Android the default, which the backup rules exclude. */
export function databaseLocation(
  os: string,
  iosLibrary: string,
): string | undefined {
  return os === 'ios' ? `${iosLibrary}/${IOS_FOLDER}` : undefined;
}

/** The open database, for the one save that can't wait (`saveNow`). */
let opened: ReturnType<typeof open> | null = null;

/**
 * Saves one small value before returning, for a crash: the app is gone before a promise would
 * settle. It throws when it can't. Everything else uses `kvSet`.
 */
export function saveNow(key: string, value: string): void {
  if (!opened) throw new Error('The database is not open');
  opened.executeSync(KV_SET_SQL, [key, value]);
}

export async function openDb(): Promise<Db> {
  const location = databaseLocation(Platform.OS, IOS_LIBRARY_PATH);
  opened = open({
    name: 'stoddle.db',
    ...(location ? { location } : {}),
  });
  const db: Db = opened;
  await migrate(db);
  return db;
}
