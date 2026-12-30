// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reads the words on a photographed front cover (2026-12-30), on the phone, with the same reader as
 * a page (`native/pageText.ts`). The reader takes a file, so the cover is written to its folder, which it
 * deletes once read. Nothing is sent.
 */
import { Images } from 'react-native-nitro-image';

import { fromBase64 } from '../../domain/coverColours';
import { inReadingOrder } from '../../domain/pageText';
import type { PageLine } from '../../domain/pageText';
import { sizeOf } from '../../ui/bookPhoto';
import { photoPath, readLines } from '../../native/pageText';

const QUALITY = 90;

/** The lines on a cover, a JPEG `data:` URI. Null when it couldn't be read at all. */
export async function readCover(image: string): Promise<PageLine[] | null> {
  try {
    const size = sizeOf(image);
    const path = size && (await photoPath());
    if (!size || !path) return null;
    const bytes = fromBase64(image.slice(image.indexOf(',') + 1));
    const picture = await Images.loadFromEncodedImageDataAsync({
      buffer: bytes.buffer as ArrayBuffer,
      ...size,
      imageFormat: 'jpg',
    });
    try {
      await picture.saveToFileAsync(path, 'jpg', QUALITY);
    } finally {
      picture.dispose();
    }
    const lines = await readLines(path);
    return lines && inReadingOrder(lines);
  } catch (error) {
    console.warn('[cover]', error);
    return null;
  }
}
