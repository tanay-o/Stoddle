// SPDX-License-Identifier: AGPL-3.0-or-later
/** What a profile holds: the symbol and colour others see, and one line About. */
import type { BindingName } from './bindings';
import { isBindingName } from './bindings';
import { singleEmoji } from './emoji';
import { cleanLetters } from './letters';

/**
 * The ten profile emojis (0.11.1, the user's pick), in the order the pickers show them. Each
 * travels by its name, never the emoji itself, so a phone draws it in its own emoji font.
 */
export const SYMBOLS = [
  'book',
  'owl',
  'cat',
  'moon',
  'flame',
  'wave',
  'tea',
  'blossom',
  'rocket',
  'headphones',
] as const;

export type SymbolName = (typeof SYMBOLS)[number];

/**
 * A profile's emoji: one of the ten by its name, or since 1.1 any other single emoji as itself.
 * Since 1.2 it can also be the reader's own letters, up to three, as `letters:MO`.
 * A phone with an older version doesn't know the later kinds and shows initials.
 */
export type ProfileSymbol = SymbolName | (string & {});

/** Each name's emoji. */
export const EMOJI: Record<SymbolName, string> = {
  book: '📚',
  owl: '🦉',
  cat: '🐈',
  moon: '🌙',
  flame: '🔥',
  wave: '🌊',
  tea: '🍵',
  blossom: '🌸',
  rocket: '🚀',
  headphones: '🎧',
};

/** What each emoji is, for screen readers. */
export const EMOJI_LABELS: Record<SymbolName, string> = {
  book: 'Books',
  owl: 'Owl',
  cat: 'Cat',
  moon: 'Moon',
  flame: 'Flame',
  wave: 'Wave',
  tea: 'Tea',
  blossom: 'Blossom',
  rocket: 'Rocket',
  headphones: 'Headphones',
};

/**
 * The line symbols before 0.11.1, as the emoji nearest each, so a look saved or sent before
 * then still shows a picture.
 */
const OLD_SYMBOLS: Record<string, SymbolName> = {
  star: 'rocket',
  leaf: 'blossom',
  cup: 'tea',
  mountain: 'rocket',
  sun: 'flame',
  feather: 'owl',
  candle: 'flame',
  key: 'book',
  flower: 'blossom',
};

const LETTERS = 'letters:';

/** Letters as they are kept and sent, or null when there are none to show. */
export function asLetters(text: string): ProfileSymbol | null {
  const letters = cleanLetters(text);
  return letters === '' ? null : LETTERS + letters;
}

/** The letters a picture shows, or null when it is an emoji or none. */
export const lettersOf = (
  symbol: ProfileSymbol | null | undefined,
): string | null =>
  symbol?.startsWith(LETTERS) ? symbol.slice(LETTERS.length) : null;

/** A name this version knows, an older symbol's emoji, any single emoji, own letters, or null. */
export function toSymbol(value: unknown): ProfileSymbol | null {
  if (isSymbolName(value)) return value;
  if (typeof value !== 'string') return null;
  if (Object.hasOwn(OLD_SYMBOLS, value)) return OLD_SYMBOLS[value]!;
  if (value.startsWith(LETTERS)) return asLetters(value.slice(LETTERS.length));
  const emoji = singleEmoji(value);
  return SYMBOLS.find(name => EMOJI[name] === emoji) ?? emoji;
}

/** The emoji to draw. */
export const emojiOf = (symbol: ProfileSymbol): string =>
  isSymbolName(symbol) ? EMOJI[symbol] : symbol;

/** What a screen reader says: it names the reader's own emoji itself. */
export const emojiLabel = (symbol: ProfileSymbol): string =>
  isSymbolName(symbol) ? EMOJI_LABELS[symbol] : lettersOf(symbol) ?? symbol;

/** As many of the reader's own emoji are kept in the picker. */
export const OWN_EMOJI_MAX = 12;

/** The picker's own emoji and letters with one more, newest last; the oldest makes room. */
export function withOwnEmoji(
  own: ProfileSymbol[],
  symbol: ProfileSymbol,
): ProfileSymbol[] {
  if (isSymbolName(symbol) || own.includes(symbol)) return own;
  return [...own, symbol].slice(-OWN_EMOJI_MAX);
}

export type PictureKind = 'initials' | 'symbol';

export interface ProfileLook {
  symbol: ProfileSymbol | null;
  colour: BindingName | null;
}

export const ABOUT_MAX = 80;

export function isSymbolName(value: unknown): value is SymbolName {
  return (
    typeof value === 'string' && (SYMBOLS as readonly string[]).includes(value)
  );
}

export function isPictureKind(value: unknown): value is PictureKind {
  return value === 'initials' || value === 'symbol';
}

/** Names this phone does not know (from a newer app, say) become none: the reader falls back to initials. */
export function parseLook(symbol: unknown, colour: unknown): ProfileLook {
  return {
    symbol: toSymbol(symbol),
    colour: isBindingName(colour) ? colour : null,
  };
}

/** Trimmed and cut at 80 characters (by code point, so an emoji is never split); '' for non-text. */
export function cleanAbout(input: unknown): string {
  if (typeof input !== 'string') return '';
  return Array.from(input.trim()).slice(0, ABOUT_MAX).join('').trim();
}
