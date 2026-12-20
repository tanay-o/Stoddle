// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which way a text file's bytes are written (1.1): UTF-8, or Windows-1252, which older Windows
 * programs save accents in. Other old encodings can't be told apart from it, so those files still
 * need saving as UTF-8. Pure.
 */

/** Whether the bytes are valid UTF-8, read to the end. */
export function isUtf8(bytes: Uint8Array): boolean {
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b < 0x80) {
      i++;
      continue;
    }
    const more = b >= 0xc2 && b <= 0xdf ? 1 : b >= 0xe0 && b <= 0xef ? 2 : b >= 0xf0 && b <= 0xf4 ? 3 : 0;
    if (more === 0 || i + more >= bytes.length) return false;
    const second = bytes[i + 1];
    // Too long a way to write it, half of a pair, or past the last character.
    if (
      (b === 0xe0 && second < 0xa0) ||
      (b === 0xed && second > 0x9f) ||
      (b === 0xf0 && second < 0x90) ||
      (b === 0xf4 && second > 0x8f)
    )
      return false;
    for (let j = 1; j <= more; j++)
      if (bytes[i + j] < 0x80 || bytes[i + j] > 0xbf) return false;
    i += more + 1;
  }
  return true;
}

/** Windows-1252's own characters, from 0x80 to 0x9F; the rest are the same as Unicode's. */
const HIGH =
  '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/** The bytes as Windows-1252 text. */
export function windows1252(bytes: Uint8Array): string {
  const parts: string[] = [];
  let part = '';
  for (const b of bytes) {
    part += b >= 0x80 && b <= 0x9f ? HIGH[b - 0x80] : String.fromCharCode(b);
    if (part.length >= 8192) {
      parts.push(part);
      part = '';
    }
  }
  parts.push(part);
  return parts.join('');
}
