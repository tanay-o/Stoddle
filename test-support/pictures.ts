// SPDX-License-Identifier: AGPL-3.0-or-later
/** The start of a PNG of this shape, as a `data:` URI: all that is read of it to know its shape. */
export function pictureOf(width: number, height: number): string {
  const four = (n: number) =>
    [16777216, 65536, 256, 1].map(by => Math.floor(n / by) % 256);
  const bytes = [
    ...[0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13],
    ...[0x49, 0x48, 0x44, 0x52],
    ...four(width),
    ...four(height),
  ];
  const { btoa } = globalThis as unknown as { btoa(text: string): string };
  return `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;
}
