// SPDX-License-Identifier: AGPL-3.0-or-later
/** What a profile holds: the symbol and colour others see, and one line About. */
import type { BindingName } from './bindings';
import { isBindingName } from './bindings';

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

/** A name this version knows, an older symbol's emoji, or null. */
export function toSymbolName(value: unknown): SymbolName | null {
  if (isSymbolName(value)) return value;
  return typeof value === 'string' ? OLD_SYMBOLS[value] ?? null : null;
}

export type PictureKind = 'initials' | 'symbol' | 'photo';

export interface ProfileLook {
  symbol: SymbolName | null;
  colour: BindingName | null;
}

export const ABOUT_MAX = 80;

export function isSymbolName(value: unknown): value is SymbolName {
  return (
    typeof value === 'string' && (SYMBOLS as readonly string[]).includes(value)
  );
}

export function isPictureKind(value: unknown): value is PictureKind {
  return value === 'initials' || value === 'symbol' || value === 'photo';
}

/** Names this phone does not know (from a newer app, say) become none: the reader falls back to initials. */
export function parseLook(symbol: unknown, colour: unknown): ProfileLook {
  return {
    symbol: toSymbolName(symbol),
    colour: isBindingName(colour) ? colour : null,
  };
}

/** Trimmed and cut at 80 characters (by code point, so an emoji is never split); '' for non-text. */
export function cleanAbout(input: unknown): string {
  if (typeof input !== 'string') return '';
  return Array.from(input.trim()).slice(0, ABOUT_MAX).join('').trim();
}
