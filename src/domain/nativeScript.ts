// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * An Indian book's title and author back in the script printed on it (user's decision 2026-12-30:
 * a Hindi book is shown in Hindi). Open Library has most of them as library catalogues spell them,
 * "Śyāmacī āī", an exact spelling with a letter or an accent for every character, so it can be
 * turned back. Anything that isn't surely such a spelling is left as it is: a wrong title would be
 * worse than one in Latin letters. The other way round is `romanise.ts`.
 */
import type { FoundBook } from './bookLookup';
import { hasDevanagari, soundKey } from './romanise';

/**
 * Where a script's block starts in Unicode; the Indian ones share Devanagari's layout. Only the
 * languages checked against real catalogue records (docs/DEVIATIONS.md): Bengali, Malayalam,
 * Punjabi and Odia weren't.
 */
const BLOCKS: Record<string, { start: number; south?: true }> = {
  hin: { start: 0x0900 },
  mar: { start: 0x0900 },
  guj: { start: 0x0a80 },
  tam: { start: 0x0b80, south: true },
  tel: { start: 0x0c00, south: true },
  kan: { start: 0x0c80, south: true },
};

const DOT = '\u0323';
const RING = '\u0325';
const LINE = '\u0331';
const MACRON = '\u0304';
const ACUTE = '\u0301';
const TILDE = '\u0303';
const DOT_ABOVE = '\u0307';

/** Each letter's place in its block. */
const CONSONANTS: Record<string, number> = {
  k: 0x15,
  kh: 0x16,
  g: 0x17,
  gh: 0x18,
  [`n${DOT_ABOVE}`]: 0x19,
  c: 0x1a,
  ch: 0x1b,
  j: 0x1c,
  jh: 0x1d,
  [`n${TILDE}`]: 0x1e,
  [`t${DOT}`]: 0x1f,
  [`t${DOT}h`]: 0x20,
  [`d${DOT}`]: 0x21,
  [`d${DOT}h`]: 0x22,
  [`n${DOT}`]: 0x23,
  t: 0x24,
  th: 0x25,
  d: 0x26,
  dh: 0x27,
  n: 0x28,
  [`n${LINE}`]: 0x29,
  p: 0x2a,
  ph: 0x2b,
  b: 0x2c,
  bh: 0x2d,
  m: 0x2e,
  y: 0x2f,
  r: 0x30,
  [`r${LINE}`]: 0x31,
  l: 0x32,
  [`l${DOT}`]: 0x33,
  [`l${LINE}`]: 0x34,
  v: 0x35,
  [`s${ACUTE}`]: 0x36,
  [`s${DOT}`]: 0x37,
  sh: 0x37,
  s: 0x38,
  h: 0x39,
};

/** A vowel by itself, and its sign after a consonant (0: the "a" every consonant carries). */
const VOWELS: Record<string, [number, number]> = {
  a: [0x05, 0],
  [`a${MACRON}`]: [0x06, 0x3e],
  i: [0x07, 0x3f],
  [`i${MACRON}`]: [0x08, 0x40],
  u: [0x09, 0x41],
  [`u${MACRON}`]: [0x0a, 0x42],
  [`r${RING}`]: [0x0b, 0x43],
  e: [0x0f, 0x47],
  ai: [0x10, 0x48],
  o: [0x13, 0x4b],
  au: [0x14, 0x4c],
};
/** The southern scripts tell short e and o from long ones. */
const SOUTHERN: Record<string, [number, number]> = {
  ...VOWELS,
  e: [0x0e, 0x46],
  [`e${MACRON}`]: [0x0f, 0x47],
  o: [0x12, 0x4a],
  [`o${MACRON}`]: [0x13, 0x4b],
};

const VIRAMA = 0x4d;
const ANUSVARA = 0x02;
const VISARGA = 0x03;
const CANDRABINDU = 0x01;

/** The nasal of each row of stops, written as a dot before a stop of its own row. */
const nasalOf = (stop: number): number =>
  stop >= 0x15 && stop <= 0x2d && stop !== 0x29
    ? [0x19, 0x1e, 0x23, 0x28, 0x2e][
        stop >= 0x2a ? 4 : Math.floor((stop - 0x15) / 5)
      ]!
    : -1;

/** The longest key of `table` at `at`, whole: not one whose letter carries another accent. */
function keyAt<T>(text: string, at: number, table: Record<string, T>): string {
  for (let length = 4; length > 0; length--) {
    const key = text.slice(at, at + length);
    if (key.length < length || !Object.hasOwn(table, key)) continue;
    if (/^\p{M}/u.test(text.slice(at + length))) continue;
    return key;
  }
  return '';
}

/** One word in `script`, or null when a letter in it isn't the spelling's. */
function word(text: string, { start, south }: (typeof BLOCKS)[string]) {
  const vowels = south ? SOUTHERN : VOWELS;
  const tamil = start === 0x0b80;
  const letter = (place: number) => String.fromCharCode(start + place);
  let out = '';
  /** Whether the last thing written was a consonant still waiting for its vowel. */
  let open = false;
  for (let i = 0; i < text.length; ) {
    const vowel = keyAt(text, i, vowels);
    if (vowel) {
      const [alone, sign] = vowels[vowel]!;
      out += open ? (sign ? letter(sign) : '') : letter(alone);
      open = false;
      i += vowel.length;
      continue;
    }
    const mark = keyAt(text, i, {
      [`m${DOT}`]: ANUSVARA,
      [`h${DOT}`]: VISARGA,
      'm\u0310': CANDRABINDU,
    });
    if (mark && !open) {
      out += letter(
        mark[0] === 'h' ? VISARGA : mark[1] === DOT ? ANUSVARA : CANDRABINDU,
      );
      i += mark.length;
      continue;
    }
    const key = keyAt(text, i, CONSONANTS);
    if (!key) return null;
    const place = CONSONANTS[key]!;
    i += key.length;
    const next = keyAt(text, i, CONSONANTS);
    if (open) out += letter(VIRAMA);
    const after = next ? CONSONANTS[next]! : -1;
    const dotted =
      nasalOf(after) === place &&
      // A doubled n is written out, except before a y: संन्यासी.
      (after !== place || /^ny/.test(text.slice(i)));
    if (!tamil && !open && dotted) {
      out += letter(ANUSVARA);
      open = false;
      continue;
    }
    out += letter(place);
    open = true;
  }
  return open ? out + letter(VIRAMA) : out;
}

/** A title in its own script, or null to leave it as it is. */
export function nativeTitle(
  text: string,
  language: string | null | undefined,
): string | null {
  const script = language ? BLOCKS[language] : undefined;
  // The catalogue's own punctuation at the end isn't the title's.
  const spelled = text.replace(/[\s/:;=,]+$/, '');
  const plain = spelled
    .normalize('NFD')
    .toLowerCase()
    .replace(/\u0332/g, LINE);
  // With no accent at all it could be any language.
  if (!script || !/\p{M}/u.test(plain)) return null;
  let sure = true;
  const out = plain.replace(/[\p{L}\p{M}]+/gu, letters => {
    const written = word(letters, script);
    if (written === null) sure = false;
    return written ?? letters;
  });
  return sure ? out : null;
}

/** Whether a title could be such a spelling, so its language is worth asking for. */
export function mayBeSpelled(title: string): boolean {
  return ['hin', 'tam'].some(code => nativeTitle(title, code) !== null);
}

/** An author in the book's script, given name first, or null to leave the name as it is. */
export function nativeName(
  name: string,
  language: string | null | undefined,
): string | null {
  const parts = name
    .replace(/[\s,]+$/, '')
    .split(/,\s*/)
    .filter(Boolean);
  return nativeTitle(
    parts.length === 2 ? `${parts[1]} ${parts[0]}` : parts.join(', '),
    language,
  );
}

/**
 * A found book with its title and author in the script printed on it. The words the reader typed
 * in Devanagari are kept as typed when they are the same: Open Library's spelling often lost an
 * accent on the way.
 */
export function inOwnScript<T extends FoundBook>(
  book: T,
  asked: { title: string; author: string } = { title: '', author: '' },
): T {
  const typed = (words: string, found: string) =>
    hasDevanagari(words) &&
    !hasDevanagari(found) &&
    soundKey(words) === soundKey(found)
      ? words.trim()
      : null;
  const title =
    typed(asked.title, book.title) ?? nativeTitle(book.title, book.language);
  if (title === null) return book;
  const author =
    typed(asked.author, book.author) ??
    nativeName(book.author, book.language) ??
    book.author;
  return { ...book, title, author };
}
