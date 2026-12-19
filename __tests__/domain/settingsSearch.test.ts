// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  SETTINGS_INDEX,
  searchSettings,
} from '../../src/domain/settingsSearch';

const titles = (query: string) => searchSettings(query).map(e => e.title);

test('nothing typed finds nothing', () => {
  expect(searchSettings('')).toEqual([]);
  expect(searchSettings('   ')).toEqual([]);
});

test('a setting is found by its name, whatever the case', () => {
  expect(searchSettings('HAPTIC')[0]).toMatchObject({
    title: 'Haptics',
    page: 'Haptics & Celebrations',
    route: 'Feedback',
  });
});

test('or by another word for it', () => {
  expect(titles('dark')).toContain('Light or dark');
  expect(titles('vibrate')).toContain('Haptics');
  expect(titles('unblock')).toContain('Blocked people');
  expect(titles('version')).toContain('About Stoddle');
});

test('Send feedback is found by what people look for when something is wrong', () => {
  for (const word of ['feedback', 'bug', 'problem', 'crash', 'contact'])
    expect(titles(word)).toContain('Send feedback');
});

test('every word typed has to match', () => {
  expect(titles('reset phone')).toEqual(['Reset this phone']);
});

test('names that start with what you typed come first', () => {
  expect(titles('re')[0]).toMatch(/^Re/);
});

test('no two entries read the same', () => {
  const keys = SETTINGS_INDEX.map(e => `${e.title}|${e.page}`);
  expect(new Set(keys).size).toBe(keys.length);
});

test('the newer notification settings are found', () => {
  expect(titles('show previews')).toEqual(['Show previews']);
  expect(titles('reminder time')).toEqual(['Reminder time']);
  expect(titles('listen in the background')).toEqual([
    'Listen for messages in the background',
  ]);
});

test('search for "tutorial" finds Help', () => {
  expect(searchSettings('tutorial').map(e => e.route)).toContain('Help');
  expect(titles('start walk')).toContain('Start walkthrough');
  expect(titles('tips')).toContain('Show tips');
});

test('Bluetooth, sync and access lead to Permissions & Sync', () => {
  for (const query of ['bluetooth', 'sync', 'permissions', 'camera', 'wifi']) {
    expect(searchSettings(query).map(e => e.route)).toContain('Permissions');
  }
});

test('covers and bindings lead to Covers (2026-12-05)', () => {
  for (const query of ['covers', 'missing cover', 'binding']) {
    expect(searchSettings(query).map(e => e.route)).toContain('Covers');
  }
});
