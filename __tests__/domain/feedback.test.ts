// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  CRASH_LIMIT,
  cleanWords,
  crashEmail,
  crashText,
  DEMO_CRASH,
  feedbackEmail,
  isDemoCrash,
  phoneName,
  playStoreUrls,
} from '../../src/domain/feedback';

const app = {
  version: '1.0.0',
  build: '36',
  system: 'Android 16',
  phone: 'Google Pixel 8',
};
const now = Date.UTC(2026, 11, 19, 12, 32);
const timeZone = 'Asia/Kolkata';

const params = (url: string) =>
  new URLSearchParams(url.slice(url.indexOf('?') + 1));

test('the feedback draft asks one question and ends with the app, the system and the phone', () => {
  const url = feedbackEmail('feedback@stoddle.test', app);
  expect(url.startsWith('mailto:feedback@stoddle.test?')).toBe(true);
  expect(params(url).get('subject')).toBe('Stoddle feedback');
  expect(params(url).get('body')).toBe(
    'What happened, or what would you like?\n\n\n\nStoddle 1.0.0 (36)\nAndroid 16, Google Pixel 8',
  );
  expect(url).not.toMatch(/[ \n]/);
});

test('the crash draft holds the report as it was shown, & and all', () => {
  const report = 'TypeError: a & b = 100%?\n  at x:1:2';
  const url = crashEmail('feedback@stoddle.test', report);
  expect(params(url).get('subject')).toBe('Stoddle crash report');
  expect(params(url).get('body')).toBe(
    `What were you doing when it closed?\n\n\n\n${report}`,
  );
});

test('a phone is named once, with its maker when the model leaves it out', () => {
  expect(phoneName('google', 'Pixel 8')).toBe('Google Pixel 8');
  expect(phoneName('OnePlus', 'OnePlus 13')).toBe('OnePlus 13');
  expect(phoneName('Apple', 'iPhone 15')).toBe('iPhone 15');
});

test('Google Play opens in its app, or else on the web', () => {
  expect(playStoreUrls('com.example.app')).toEqual([
    'market://details?id=com.example.app',
    'https://play.google.com/store/apps/details?id=com.example.app',
  ]);
});

describe('what a report says', () => {
  test('the app, the phone, when, the error, and only places in the bundle', () => {
    const error = new TypeError("Cannot read property 'title' of undefined");
    error.stack = `TypeError: Cannot read property 'title' of undefined
    at openBook (address at index.android.bundle:1:482913)
    at anonymous (address at /data/app/somebody/index.android.bundle:1:481207)
    at apply (native)`;
    expect(crashText(error, app, now, timeZone)).toBe(
      `Stoddle 1.0.0 (36)
Android 16, Google Pixel 8
19 December 2026, 18:02

TypeError: Cannot read property [removed] of undefined
  at index.android.bundle:1:482913
  at index.android.bundle:1:481207`,
    );
  });

  test('something thrown that is not an error still makes a report', () => {
    expect(crashText('gone', app, now, timeZone)).toContain('\nError: gone');
    expect(crashText(undefined, app, now, timeZone)).toContain('\nError:');
    expect(crashText({ message: 4 }, app, now, timeZone)).toContain(
      '\nError: 4',
    );
  });

  test('a long stack and a long message stay within the limit', () => {
    const error = new Error('word '.repeat(2000));
    error.stack = Array.from(
      { length: 500 },
      (_, i) => `    at f (address at main.jsbundle:1:${1000 + i})`,
    ).join('\n');
    const text = crashText(error, app, now, timeZone);
    expect(text.length).toBeLessThanOrEqual(CRASH_LIMIT);
    // The frames nearest the error are the ones kept, whole.
    expect(text).toContain('main.jsbundle:1:1000\n');
    expect(text).toMatch(/main\.jsbundle:1:\d{4}$/);
  });
});

describe('what is taken out', () => {
  test.each([
    ['no peer off1qxyz07abc here', 'no peer [removed] here'],
    ['sent by ada.l+x@mail.example.com!', 'sent by [removed]'],
    ['book "Ender\'s Game" missing', 'book [removed] missing'],
    ["book 'Ender's Game' missing", 'book [removed] missing'],
    ['book “Emma” and ‘Dune’', 'book [removed] and [removed]'],
    ['book «Emma» or `Dune`', 'book [removed] or [removed]'],
    ['Unexpected token in "Emma by', 'Unexpected token in [removed]'],
    ["Can't open it, won't retry", "Can't open it, won't retry"],
    ['open file:///var/mobile/a/b.csv failed', 'open [removed] failed'],
    ['open /data/user/0/My Books 2026.csv failed', 'open [removed] failed'],
    ['open content://media/external/12', 'open [removed]'],
    ['open C:\\Users\\Ada\\x', 'open [removed]'],
    ['read and/or write', 'read and/or write'],
  ])('%s', (said, left) => expect(cleanWords(said)).toBe(left));

  test('nothing half removed is left when a message is cut short', () => {
    const message = `${'x '.repeat(
      150,
    )}off1secretaddress "A Title Nobody Should See"`;
    const text = crashText(new Error(message), app, now, timeZone);
    expect(text).not.toMatch(/off1|Title/);
  });
});

test("the demo's report says it is a sample, and only it counts as one", () => {
  expect(isDemoCrash(DEMO_CRASH)).toBe(true);
  expect(DEMO_CRASH).toMatch(/sample/i);
  expect(isDemoCrash(crashText(new Error('x'), app, now, timeZone))).toBe(
    false,
  );
});
