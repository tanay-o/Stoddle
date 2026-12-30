// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The shape of a picture kept as a `data:` URI, read from its first bytes without opening it: every
 * cover on a screen is asked for its shape before it is drawn. JPEG, PNG, GIF and WebP.
 */

const CODE = new Int8Array(128).fill(-1);
[...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach(
  (letter, i) => {
    CODE[letter.charCodeAt(0)] = i;
  },
);

/** The width of the picture for its height, or null when it can't be read. */
export function pictureShape(uri: string | null | undefined): number | null {
  if (!uri) return null;
  const comma = uri.indexOf(';base64,');
  if (comma < 0 || comma > 64) return null;
  const start = comma + 8;
  const sixth = (at: number) => {
    const code = at < uri.length ? uri.charCodeAt(at) : 0;
    return code < 128 ? CODE[code] : -1;
  };
  /** Byte `i` of the picture, or -1 past its end. */
  const byte = (i: number): number => {
    const at = start + Math.floor(i / 3) * 4 + (i % 3);
    const [a, b] = [sixth(at), sixth(at + 1)];
    if (a < 0 || b < 0) return -1;
    /* eslint-disable no-bitwise */
    return i % 3 === 0
      ? (a << 2) | (b >> 4)
      : i % 3 === 1
      ? ((a & 15) << 4) | (b >> 2)
      : ((a & 3) << 6) | b;
    /* eslint-enable no-bitwise */
  };
  const big = (i: number) => byte(i) * 256 + byte(i + 1);
  const little = (i: number) => byte(i + 1) * 256 + byte(i);
  const says = (i: number, letters: string) =>
    [...letters].every((letter, n) => byte(i + n) === letter.charCodeAt(0));
  const shape = (width: number, height: number) =>
    width > 0 && height > 0 ? width / height : null;

  if (byte(0) === 0xff && byte(1) === 0xd8) {
    // From one part to the next, until the one with the size.
    for (let i = 2, parts = 0; parts < 200; parts++) {
      if (byte(i) !== 0xff) return null;
      const kind = byte(i + 1);
      if (kind === 0xff) {
        i++;
        continue;
      }
      if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind))
        return shape(big(i + 7), big(i + 5));
      const long = big(i + 2);
      if (long < 2) return null;
      i += 2 + long;
    }
    return null;
  }
  if (says(1, 'PNG')) return shape(big(18), big(22));
  if (says(0, 'GIF8')) return shape(little(6), little(8));
  if (says(0, 'RIFF') && says(8, 'WEBP')) {
    if (says(12, 'VP8X'))
      return shape(
        little(24) + byte(26) * 65536 + 1,
        little(27) + byte(29) * 65536 + 1,
      );
    // Its two sizes are 14 bits each, side by side.
    if (says(12, 'VP8L'))
      return shape(
        (little(21) % 16384) + 1,
        Math.floor(little(22) / 64) + (byte(24) % 16) * 1024 + 1,
      );
    if (says(12, 'VP8 ')) return shape(little(26) % 16384, little(28) % 16384);
  }
  return null;
}
