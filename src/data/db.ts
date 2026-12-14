// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';
import { IOS_LIBRARY_PATH, open } from '@op-engineering/op-sqlite';

import { migrate } from './schema';
import type { Db } from './schema';

/** The folder AppDelegate.swift keeps out of iCloud and computer backups. Must match `LocalStorage.folderName`. */
export const IOS_FOLDER = 'Stoddle';

/** Where the database lives: on iOS a backup-excluded folder; on Android the default, which the backup rules exclude. */
export function databaseLocation(
  os: string,
  iosLibrary: string,
): string | undefined {
  return os === 'ios' ? `${iosLibrary}/${IOS_FOLDER}` : undefined;
}

export async function openDb(): Promise<Db> {
  const location = databaseLocation(Platform.OS, IOS_LIBRARY_PATH);
  const db: Db = open({
    name: 'stoddle.db',
    ...(location ? { location } : {}),
  });
  await migrate(db);
  return db;
}
