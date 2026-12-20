// SPDX-License-Identifier: AGPL-3.0-or-later
import { strToU8 } from 'fflate';

import { isUtf8, windows1252 } from '../../src/domain/textEncoding';

const bytes = (...b: number[]) => Uint8Array.from(b);

test('UTF-8 in any script is UTF-8', () => {
  for (const text of ['', 'Dune', 'Brontë', 'श्यामची आई', '漢字', '📚'])
    expect(isUtf8(strToU8(text))).toBe(true);
});

test('accents saved by older Windows programs are not', () => {
  // "Brontë" and "García" in Windows-1252.
  expect(isUtf8(bytes(0x42, 0x72, 0x6f, 0x6e, 0x74, 0xeb))).toBe(false);
  expect(isUtf8(bytes(0x47, 0x61, 0x72, 0x63, 0xed, 0x61))).toBe(false);
  // Cut short, overlong, a surrogate half and past the last character.
  expect(isUtf8(bytes(0xe0, 0xa4))).toBe(false);
  expect(isUtf8(bytes(0xc0, 0xaf))).toBe(false);
  expect(isUtf8(bytes(0xed, 0xa0, 0x80))).toBe(false);
  expect(isUtf8(bytes(0xf5, 0x80, 0x80, 0x80))).toBe(false);
});

test('reads Windows-1252, curly quotes and all', () => {
  expect(windows1252(bytes(0x42, 0x72, 0x6f, 0x6e, 0x74, 0xeb))).toBe('Brontë');
  expect(windows1252(bytes(0x93, 0x44, 0x94, 0x96, 0x80))).toBe('“D”–€');
});
