// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The letters a reader puts on their picture (1.2): at most three, in any script. They go to
 * circles and come from other phones, so spaces, emoji and characters nobody can see are left out,
 * and marks that sit on a letter are few. Written by hand for the same reason as `emoji.ts`. Pure.
 */
import { isPictograph } from './emoji';

export const LETTERS_MAX = 3;
/** Enough for any real letter; more would run over the picture. */
const MARKS_MAX = 3;

/** Marks that belong to the letter before them, as pairs of first and last. */
// prettier-ignore
const MARKS = [
  0x0300, 0x036f, 0x0483, 0x0489, 0x0591, 0x05bd, 0x05bf, 0x05bf, 0x05c1, 0x05c2,
  0x05c4, 0x05c5, 0x05c7, 0x05c7, 0x0610, 0x061a, 0x064b, 0x065f, 0x0670, 0x0670,
  0x06d6, 0x06dc, 0x06df, 0x06e4, 0x06e7, 0x06e8, 0x06ea, 0x06ed, 0x0e31, 0x0e31,
  0x0e34, 0x0e3a, 0x0e47, 0x0e4e, 0x0eb1, 0x0eb1, 0x0eb4, 0x0ebc, 0x0ec8, 0x0ece,
  0x102b, 0x103e, 0x17b4, 0x17d3, 0x1ab0, 0x1aff, 0x1dc0, 0x1dff, 0x20d0, 0x20ff,
  0x3099, 0x309a, 0xfe20, 0xfe2f,
];

/** Spaces, controls, joiners, direction marks and other characters nobody can see. */
// prettier-ignore
const UNSEEN = [
  0x0000, 0x0020, 0x007f, 0x00a0, 0x00ad, 0x00ad, 0x034f, 0x034f, 0x061c, 0x061c,
  0x115f, 0x1160, 0x1680, 0x1680, 0x180b, 0x180f, 0x2000, 0x200f, 0x2028, 0x202f,
  0x205f, 0x206f, 0x2800, 0x2800, 0x3000, 0x3000, 0x3164, 0x3164, 0xd800, 0xf8ff,
  0xfe00, 0xfe0f, 0xfeff, 0xfeff, 0xffa0, 0xffa0, 0xfff0, 0xffff,
];

const within = (c: number, ranges: readonly number[]): boolean => {
  for (let i = 0; i < ranges.length; i += 2)
    if (c >= ranges[i]! && c <= ranges[i + 1]!) return true;
  return false;
};

/** Hindi, Bengali, Tamil and the other scripts of India keep their marks at the same places. */
const isIndicMark = (c: number): boolean => {
  if (c < 0x0900 || c > 0x0d7f) return false;
  const at = c % 0x80;
  return (
    at <= 0x03 ||
    (at >= 0x3a && at <= 0x4d && at !== 0x3d) ||
    (at >= 0x51 && at <= 0x57) ||
    at === 0x62 ||
    at === 0x63
  );
};

/** What of `text` can stand on a picture: up to three letters, each with its marks. */
export function cleanLetters(text: unknown): string {
  if (typeof text !== 'string') return '';
  let out = '';
  let letters = 0;
  let marks = 0;
  // A long text from elsewhere is never read to its end.
  for (const each of Array.from(text.slice(0, 200))) {
    const c = each.codePointAt(0)!;
    // Flags, skin tones and tags are no letters either; rare Chinese ones, after 0x20000, are.
    const sign = (c >= 0x1f000 && c < 0x20000) || c >= 0xe0000;
    if (within(c, UNSEEN) || isPictograph(c) || sign) continue;
    if (within(c, MARKS) || isIndicMark(c)) {
      if (letters === 0 || marks === MARKS_MAX) continue;
      marks++;
    } else {
      if (letters === LETTERS_MAX) break;
      letters++;
      marks = 0;
    }
    out += each;
  }
  return out;
}
