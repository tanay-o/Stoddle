// SPDX-License-Identifier: AGPL-3.0-or-later
import { parseStartTab, startTab } from '../../src/domain/startTab';

test('the app opens on the saved tab while it is on the dial', () => {
  expect(startTab('Messages', ['Log', 'Messages', 'Me'])).toBe('Messages');
});

test('a tab taken off the dial, or not earned, opens Log', () => {
  expect(startTab('Events', ['Log', 'Circles', 'Me'])).toBe('Log');
});

test('Log opens even when it is off the dial and it is the choice', () => {
  expect(startTab('Log', ['Circles', 'Me'])).toBe('Log');
});

test('anything else saved is Log', () => {
  expect(parseStartTab(null)).toBe('Log');
  expect(parseStartTab('People')).toBe('Log');
  expect(parseStartTab('Circles')).toBe('Circles');
});
