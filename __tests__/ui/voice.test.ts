// SPDX-License-Identifier: AGPL-3.0-or-later
/** The parts of docs/VOICE.md a test can check, over all the text in src/. */
import { shownText } from '../../test-support/shownText';

export {};

// The demo's circles talk like people, the picks' lines are their books' own, and search words are what readers type.
const lines = shownText('.').filter(
  l =>
    !/domain\/(demo|oldDemo|exportData|importCsv|quotedPicks)\.ts/.test(
      l.file,
    ) && !(l.at === 'SETTINGS_INDEX' && /^[a-z]/.test(l.text)),
);
/** The words themselves, without the code in a template's `${…}`. */
const words = (text: string) => {
  let depth = 0;
  return [...text]
    .filter((c, i) => {
      if (c === '$' && text[i + 1] === '{') depth++;
      else if (depth && c === '{' && text[i - 1] !== '$') depth++;
      const shown = depth === 0;
      if (depth && c === '}') depth--;
      return shown;
    })
    .join('');
};
const having = (pattern: RegExp) =>
  lines
    .filter(l => pattern.test(words(l.text)))
    .map(l => `${l.file}:${l.line} ${l.text}`);

test('there is text to check', () => {
  expect(lines.length).toBeGreaterThan(1500);
});

test('no word on the avoid list', () => {
  expect(
    having(/\b(unable|unlock\w*|failed|invalid|encrypted|mesh|device)\b/i),
  ).toEqual([]);
});

test('no exclamation marks', () => {
  expect(having(/!/)).toEqual([]);
});

test('alerts and buttons are in sentence case', () => {
  expect(
    having(
      /^(Not Now|Try Again|Turn On|Learn More|Open Library|Keep|Remove|Delete|Add|Change|Discard|Stop|Move|Mark|Read|Reset|Clear) [A-Z][a-z]+$/,
    ).filter(l => !/Open Library|Stoddle|Bluetooth/.test(l)),
  ).toEqual([]);
});

test('nothing sends a reader to Home or Log, which are Circles and Shelf now', () => {
  expect(having(/\b(on|from) (your )?(Home|Log)\b(?! reading)/)).toEqual([]);
});
