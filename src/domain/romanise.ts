// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Devanagari (Hindi, Marathi) in Latin letters, for looking a book up (2026-12-30). Open Library's
 * Indian books mostly came from library catalogues, which file "श्यामची आई" as "Syāmacī āī", so the
 * title as printed on the book finds nothing. This spells it their way, without the accents, which
 * Open Library's search ignores. Never shown to the reader.
 */
import { normalise } from './importCsv';

const VOWELS: Record<string, string> = {
  अ: 'a',
  आ: 'a',
  इ: 'i',
  ई: 'i',
  उ: 'u',
  ऊ: 'u',
  ऋ: 'r',
  ऍ: 'e',
  ऎ: 'e',
  ए: 'e',
  ऐ: 'ai',
  ऑ: 'o',
  ऒ: 'o',
  ओ: 'o',
  औ: 'au',
};

/** Vowel signs, which take the place of the "a" a consonant carries. */
const SIGNS: Record<string, string> = {
  'ा': 'a',
  'ि': 'i',
  'ी': 'i',
  'ु': 'u',
  'ू': 'u',
  'ृ': 'r',
  'ॅ': 'e',
  'ॆ': 'e',
  'े': 'e',
  'ै': 'ai',
  'ॉ': 'o',
  'ॊ': 'o',
  'ो': 'o',
  'ौ': 'au',
  // The virama: no vowel at all.
  '्': '',
};

const CONSONANTS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'c',
  छ: 'ch',
  ज: 'j',
  झ: 'jh',
  ञ: 'n',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  ळ: 'l',
  व: 'v',
  श: 's',
  ष: 's',
  स: 's',
  ह: 'h',
};

const NUKTA = '\u093C';
/** Consonants a dot below changes. */
const DOTTED: Record<string, string> = {
  क: 'q',
  ज: 'z',
  ड: 'r',
  ढ: 'rh',
  फ: 'f',
};

const DEVANAGARI = /[\u0900-\u097F]/;

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI.test(text);
}

/** The text with its Devanagari in Latin letters, everything else as it was. */
export function romanise(text: string): string {
  if (!hasDevanagari(text)) return text;
  // NFC always writes a dotted letter as the letter and its dot.
  const chars = [...text.normalize('NFC')];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]!;
    const plain = CONSONANTS[char];
    if (plain !== undefined) {
      const dotted = chars[i + 1] === NUKTA;
      if (dotted) i++;
      out += (dotted && DOTTED[char]) || plain;
      const sign = SIGNS[chars[i + 1] ?? ''];
      if (sign === undefined) out += 'a';
      else {
        out += sign;
        i++;
      }
    } else if (char === 'ं' || char === 'ँ') {
      // The nasal dot is an n before the sounds made with the tongue, an m before anything else.
      out += /[क-न]/.test(chars[i + 1] ?? '') ? 'n' : 'm';
    } else if (char === 'ः') out += 'h';
    else if (char >= '०' && char <= '९')
      out += String(char.charCodeAt(0) - '०'.charCodeAt(0));
    else if (char === 'ॐ') out += 'om';
    else if (VOWELS[char] !== undefined) out += VOWELS[char];
    // Anything left of the script (a danda, a stray sign) says nothing to a search.
    else out += hasDevanagari(char) ? ' ' : char;
  }
  return out.replace(/ {2,}/g, ' ').trim();
}

/**
 * A key that is the same for the same words however they were put into Latin letters: "Shyamchi
 * Aai", "Syāmacī āī" and "श्यामची आई". Readers, publishers and libraries each write sh or s, ch or c,
 * aa or a, and leave out the "a" that isn't spoken or don't. Only for comparing a title in
 * Devanagari with one in Latin letters: it is too loose for two in the same script.
 */
export function soundKey(text: string): string {
  return normalise(romanise(text))
    .replace(/([sc])h/g, '$1')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/w/g, 'v')
    .replace(/a/g, '')
    .replace(/ +/g, ' ')
    .trim();
}
