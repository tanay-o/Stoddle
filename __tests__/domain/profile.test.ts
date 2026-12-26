// SPDX-License-Identifier: AGPL-3.0-or-later
import { singleEmoji } from '../../src/domain/emoji';
import {
  ABOUT_MAX,
  EMOJI,
  OWN_EMOJI_MAX,
  SYMBOLS,
  asLetters,
  cleanAbout,
  emojiLabel,
  emojiOf,
  lettersOf,
  parseLook,
  withOwnEmoji,
} from '../../src/domain/profile';

test('ten emojis, each drawn by its name', () => {
  expect(SYMBOLS).toHaveLength(10);
  expect(SYMBOLS.map(name => EMOJI[name]).join(' ')).toBe(
    '📚 🦉 🐈 🌙 🔥 🌊 🍵 🌸 🚀 🎧',
  );
});

test('a symbol from before 0.11.1 shows as the nearest emoji', () => {
  expect(parseLook('star', 'plum').symbol).toBe('rocket');
  expect(parseLook('cup', null).symbol).toBe('tea');
  expect(parseLook('leaf', null).symbol).toBe('blossom');
  expect(parseLook('flower', null).symbol).toBe('blossom');
  expect(parseLook('candle', null).symbol).toBe('flame');
  expect(parseLook('key', null).symbol).toBe('book');
  expect(parseLook('feather', null).symbol).toBe('owl');
  expect(parseLook('mountain', null).symbol).toBe('rocket');
  expect(parseLook('sun', null).symbol).toBe('flame');
});

test('parseLook keeps known names', () => {
  expect(parseLook('moon', 'sage')).toEqual({ symbol: 'moon', colour: null });
  expect(parseLook('moon', 'plum')).toEqual({ symbol: 'moon', colour: 'plum' });
});

test('parseLook drops unknown names and non-text', () => {
  expect(parseLook('dragon', 42)).toEqual({ symbol: null, colour: null });
  expect(parseLook('', '')).toEqual({ symbol: null, colour: null });
  expect(parseLook(undefined, null)).toEqual({ symbol: null, colour: null });
});

test('cleanAbout trims and cuts at 80', () => {
  expect(cleanAbout('  hi  ')).toBe('hi');
  expect(cleanAbout('a'.repeat(81))).toBe('a'.repeat(ABOUT_MAX));
  expect(cleanAbout(null)).toBe('');
  expect(cleanAbout(7)).toBe('');
});

test('cleanAbout does not split an emoji', () => {
  const text = '😀'.repeat(81);
  expect(Array.from(cleanAbout(text))).toHaveLength(80);
  expect(cleanAbout(text)).toBe('😀'.repeat(80));
});

test('any single emoji is kept as itself, and one of the ten by its name (1.1)', () => {
  expect(parseLook('🌻', 'plum').symbol).toBe('🌻');
  expect(emojiOf('🌻')).toBe('🌻');
  expect(parseLook('🦉', 'plum').symbol).toBe('owl');
  expect(emojiOf('owl')).toBe('🦉');
  expect(parseLook('🌻🌻', 'plum').symbol).toBeNull();
  expect(parseLook('constructor', 'plum').symbol).toBeNull();
});

test('own letters travel in the emoji’s place, and an emoji’s name is never taken for them (1.2)', () => {
  const mo = asLetters('MO');
  expect(parseLook(mo, 'plum').symbol).toBe(mo);
  expect(lettersOf(mo)).toBe('MO');
  expect(emojiLabel(mo!)).toBe('MO');
  expect(lettersOf(asLetters('cat'))).toBe('cat');
  expect(lettersOf('cat')).toBeNull();
  expect(lettersOf(null)).toBeNull();
  expect(asLetters('  ')).toBeNull();
  // From another phone: cut to three, and nothing when none is a letter.
  expect(lettersOf(parseLook('letters:ABCDEF', 'plum').symbol)).toBe('ABC');
  expect(parseLook('letters:', 'plum').symbol).toBeNull();
  expect(parseLook('letters:🦊', 'plum').symbol).toBeNull();
  // What a version before this makes of them: not a name, not one emoji, so initials.
  expect(singleEmoji(mo)).toBeNull();
});

test('the picker keeps your own emoji once each, the newest of them', () => {
  expect(withOwnEmoji(['🌻'], '🌻')).toEqual(['🌻']);
  expect(withOwnEmoji(['🌻'], 'owl')).toEqual(['🌻']);
  expect(withOwnEmoji(['🌻'], '🐝')).toEqual(['🌻', '🐝']);
  const full = Array.from({ length: OWN_EMOJI_MAX }, (_, i) =>
    String.fromCodePoint(0x1f600 + i),
  );
  expect(withOwnEmoji(full, '🐝')).toEqual([...full.slice(1), '🐝']);
});
