// SPDX-License-Identifier: AGPL-3.0-or-later
import { databaseLocation, IOS_FOLDER } from '../../src/data/db';

const fs = require('fs');

// Jest runs from the repo root.
const read = (path: string): string => fs.readFileSync(path, 'utf8');

jest.mock('@op-engineering/op-sqlite', () => ({
  open: jest.fn(),
  IOS_LIBRARY_PATH: '/lib',
}));

describe('databaseLocation', () => {
  test('iOS keeps the database in the backup-excluded folder', () => {
    expect(databaseLocation('ios', '/var/app/Library')).toBe(
      '/var/app/Library/Stoddle',
    );
    expect(IOS_FOLDER).toBe('Stoddle');
  });

  test('Android keeps the default, which the backup rules exclude', () => {
    expect(databaseLocation('android', '')).toBeUndefined();
  });
});

test('the Swift side uses the same folder name', () => {
  const swift = read('ios/Stoddle/AppDelegate.swift');
  expect(swift).toContain(`static let folderName = "${IOS_FOLDER}"`);
});

test('Android excludes everything from cloud backup and device transfer', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
  expect(manifest).toContain('android:allowBackup="false"');
  expect(manifest).toContain(
    'android:dataExtractionRules="@xml/data_extraction_rules"',
  );
  const rules = read('android/app/src/main/res/xml/data_extraction_rules.xml');
  for (const section of ['cloud-backup', 'device-transfer']) {
    const body = rules.split(`<${section}>`)[1].split(`</${section}>`)[0];
    for (const domain of [
      'root',
      'file',
      'database',
      'sharedpref',
      'external',
    ]) {
      expect(body).toContain(`<exclude domain="${domain}" path="." />`);
    }
  }
});
