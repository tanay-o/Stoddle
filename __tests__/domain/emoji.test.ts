// SPDX-License-Identifier: AGPL-3.0-or-later
import { singleEmoji } from '../../src/domain/emoji';

test.each([
  ['a plain one', '🌻'],
  ['with a skin tone', '👋🏽'],
  ['a family', '👨‍👩‍👧‍👦'],
  ['a couple with skin tones', '👩🏻‍❤️‍💋‍👨🏼'],
  ['a job', '👩‍🚀'],
  ['a flag', '🇮🇳'],
  ['a flag of tags', '🏴󠁧󠁢󠁳󠁣󠁴󠁿'],
  ['a pirate flag', '🏴‍☠️'],
  ['a keycap', '7️⃣'],
  ['an old sign', '❤️'],
])('%s is one emoji', (_name, emoji) => {
  expect(singleEmoji(` ${emoji} `)).toBe(emoji);
});

test('an old sign without its emoji style gets it', () => {
  expect(singleEmoji('\u2764')).toBe('\u2764\uFE0F');
});

test.each([
  ['nothing', ''],
  ['spaces', '   '],
  ['a letter', 'a'],
  ['a digit', '7'],
  ['a word', 'owl'],
  ['two', '🌻🌻'],
  ['one and a letter', '🌻a'],
  ['half a flag', '🇮'],
  ['two flags', '🇮🇳🇫🇷'],
  ['a joiner at the end', '👩\u200d'],
  ['a skin tone alone', '🏽'],
  ['markup', '<b>🌻</b>'],
  ['something very long', '👩‍'.repeat(500) + '👩'],
  ['a number', 7],
  ['null', null],
])('%s is not', (_name, text) => {
  expect(singleEmoji(text)).toBeNull();
});

test('every sign drawn as an emoji is taken, and no letter, digit or mark is', () => {
  for (let c = 0x20; c <= 0x1ffff; c++) {
    if (c >= 0xd800 && c <= 0xdfff) continue;
    const text = String.fromCodePoint(c);
    const taken = singleEmoji(text) !== null;
    const flagHalfOrTone = /\p{Regional_Indicator}|\p{Emoji_Modifier}/u.test(
      text,
    );
    if (/\p{Emoji_Presentation}/u.test(text) && !flagHalfOrTone)
      expect([text, taken]).toEqual([text, true]);
    else if (
      !/\p{Extended_Pictographic}/u.test(text) &&
      /[\p{L}\p{N}\p{P}\p{M}]/u.test(text)
    )
      expect([text, taken]).toEqual([text, false]);
  }
});
