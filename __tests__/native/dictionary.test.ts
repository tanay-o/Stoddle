// SPDX-License-Identifier: AGPL-3.0-or-later
import { Linking, NativeModules, Platform } from 'react-native';

import { searchUrl } from '../../src/domain/words';

const openWeb = jest.fn<Promise<boolean>, [string]>();
NativeModules.RCDictionary = {
  hasDefinition: jest.fn(async () => true),
  define: jest.fn(async () => true),
  openWeb,
};
// Loaded after the fake module is in place, since it reads the module once.
const { searchWeb, takeLaunchedAway } =
  require('../../src/native/dictionary') as typeof import('../../src/native/dictionary');

const os = Platform.OS;
let open: jest.SpyInstance;
beforeEach(() => {
  openWeb.mockReset();
  openWeb.mockResolvedValue(true);
  open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  takeLaunchedAway();
});
afterEach(() => {
  open.mockRestore();
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
});
afterAll(() => {
  delete NativeModules.RCDictionary;
});

function onPlatform(name: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { value: name, configurable: true });
}

test('on iPhone, Search the web opens the Safari app, not a page inside Stoddle', async () => {
  onPlatform('ios');
  await searchWeb('kanly');
  expect(openWeb).not.toHaveBeenCalled();
  expect(open).toHaveBeenCalledWith(searchUrl('kanly'));
  expect(takeLaunchedAway()).toBe(true);
});

test('on Android, Search the web still hands the word to the browser through the module', async () => {
  onPlatform('android');
  await searchWeb('kanly');
  expect(openWeb).toHaveBeenCalledWith(searchUrl('kanly'));
  expect(open).not.toHaveBeenCalled();
  expect(takeLaunchedAway()).toBe(true);
});
