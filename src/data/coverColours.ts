// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The main colours of a cover kept on the phone, read from its JPEG with a pure-JS decoder, so
 * iPhone and Android read the same colours. Nothing leaves the phone. Results are kept by image.
 */
import { decode } from 'jpeg-js';

import { fromBase64, mainColours } from '../domain/coverColours';

const JPEG = /^data:image\/jpeg;base64,/;
const cache = new Map<string, string[]>();

/** Up to three main colours of a `data:` JPEG cover, or none for anything else. */
export function coverColours(image: string | undefined | null): string[] {
  if (!image || !JPEG.test(image)) return [];
  const known = cache.get(image);
  if (known) return known;
  let colours: string[] = [];
  try {
    const picture = decode(fromBase64(image.replace(JPEG, '')), {
      useTArray: true,
      formatAsRGBA: true,
      maxResolutionInMP: 4,
      maxMemoryUsageInMB: 64,
    });
    colours = mainColours(picture.data, picture.width, picture.height, 3);
  } catch {
    colours = [];
  }
  cache.set(image, colours);
  return colours;
}

/**
 * The colours already read for `image`, without decoding: null when they aren't known yet, none for
 * no image or a picture that isn't a `data:` JPEG. Screens use this while they open.
 */
export function knownCoverColours(
  image: string | undefined | null,
): string[] | null {
  if (!image || !JPEG.test(image)) return [];
  return cache.get(image) ?? null;
}

/**
 * The colours of `image`, decoded after the current frame and any work already queued, so a screen
 * that is opening or moving never waits on the decode.
 */
export function coverColoursLater(
  image: string | undefined | null,
): Promise<string[]> {
  const known = knownCoverColours(image);
  if (known) return Promise.resolve(known);
  return new Promise(resolve => {
    setTimeout(() => resolve(coverColours(image)), 0);
  });
}
