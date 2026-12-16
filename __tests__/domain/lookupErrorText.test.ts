// SPDX-License-Identifier: AGPL-3.0-or-later
import { lookupErrorText } from '../../src/domain/lookupErrorText';

describe('lookupErrorText', () => {
  test('offline says so, and what to do next', () => {
    expect(lookupErrorText('offline', 'fill', 'offline', 'ios').text).toBe(
      "You're offline, so fill in the details yourself.",
    );
    expect(
      lookupErrorText('offline', 'later', 'offline', 'android').text,
    ).toContain('Connect to Wi-Fi or mobile data');
  });

  test('a slow answer and a broken server read differently', () => {
    const slow = lookupErrorText('timeout', 'later', 'wifi', 'ios').text;
    const down = lookupErrorText('server', 'later', 'wifi', 'ios').text;
    expect(slow).toContain('took too long');
    expect(down).toContain("isn't answering");
    expect(down).toContain('Try again later.');
    expect(lookupErrorText('server', 'fill', 'wifi', 'ios').text).toContain(
      'Fill in the details yourself.',
    );
  });

  test('on iOS mobile data, a failed request points to Settings', () => {
    const text = lookupErrorText('network', 'fill', 'cellular', 'ios');
    expect(text.settings).toBe(true);
    expect(text.text).toContain('mobile data in Settings');
  });

  test('elsewhere a failed request asks to check the connection', () => {
    for (const [connection, os] of [
      ['wifi', 'ios'],
      ['cellular', 'android'],
      ['unknown', 'ios'],
    ] as const) {
      const text = lookupErrorText('network', 'later', connection, os);
      expect(text.settings).toBe(false);
      expect(text.text).toContain('Check your connection');
    }
  });

  test('busy asks for a few minutes', () => {
    expect(lookupErrorText('busy', 'later', 'wifi', 'ios').text).toBe(
      'Open Library is busy. Try again in a few minutes.',
    );
    expect(lookupErrorText('busy', 'fill', 'wifi', 'ios').text).toBe(
      'Open Library is busy. Fill in the details yourself.',
    );
  });
});

test('busy names the limit that was reached (2026-12-16)', () => {
  expect(lookupErrorText('busy', 'later', 'wifi', 'ios', 'limit').text).toBe(
    "Open Library's request limit was reached. Try again in a few minutes.",
  );
  expect(lookupErrorText('busy', 'fill', 'wifi', 'ios', 'isbnLimit').text).toBe(
    "Open Library's limit for covers by ISBN was reached. Fill in the details yourself.",
  );
});
