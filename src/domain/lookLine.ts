// SPDX-License-Identifier: AGPL-3.0-or-later
/** The small dry line beside the picture in setup (1.2). Pure. */
import { isSymbolName, lettersOf } from './profile';
import type { ProfileSymbol, SymbolName } from './profile';

const LINES: Record<SymbolName, string> = {
  book: 'On the nose. The books approve.',
  owl: 'Up late again, then.',
  cat: 'It will sit on the page.',
  moon: 'The moon has excellent references.',
  flame: 'Keep it away from the paperbacks.',
  wave: 'Good for beach reads.',
  tea: 'Mind the pages.',
  blossom: 'Pressed between chapters.',
  rocket: 'Straight to the last page.',
  headphones: 'Audiobooks count.',
};

export const lookLine = (symbol: ProfileSymbol | null): string =>
  symbol === null || lettersOf(symbol) !== null
    ? 'Like a name inside the cover.'
    : isSymbolName(symbol)
    ? LINES[symbol]
    : 'Nobody else has that one.';
