// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  ABOUT_MAX,
  EMOJI,
  SYMBOLS,
  cleanAbout,
  parseLook,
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
