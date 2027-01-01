// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A photo of a book (1.2, F27), in memory only: opened the right way up at a size that is quick to
 * draw, searched for the book's corners, and straightened into the flat picture that is kept.
 */
import {
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
} from '@shopify/react-native-skia';
import type { SkImage } from '@shopify/react-native-skia';

import { findCorners, mapping, straightSize } from '../domain/bookCorners';
import type { Quad } from '../domain/bookCorners';
import { alike } from '../domain/samePicture';
import { decoded, painted, pixelsOf } from './painted';

/** The longest side a photo is worked on at: twice what is kept, so the corners can be exact. */
const LONGEST = 1800;
/** The longest side it is searched at. */
const SEARCHED = 640;
const QUALITY = 85;

export interface BookPhoto {
  image: SkImage;
  width: number;
  height: number;
}

function resized(image: SkImage, longest: number): SkImage {
  const scale = Math.min(1, longest / Math.max(image.width(), image.height()));
  const wide = Math.max(1, Math.round(image.width() * scale));
  const tall = Math.max(1, Math.round(image.height() * scale));
  return painted(wide, tall, 1, canvas =>
    canvas.drawImageRectOptions(
      image,
      Skia.XYWHRect(0, 0, image.width(), image.height()),
      Skia.XYWHRect(0, 0, wide, tall),
      FilterMode.Linear,
      MipmapMode.Linear,
    ),
  );
}

/** Opens a photo: the camera's bytes, or a `data:` URI. Throws when it isn't a picture. */
export function openPhoto(from: ArrayBuffer | string): BookPhoto {
  const whole =
    typeof from === 'string'
      ? decoded(from)
      : Skia.Image.MakeImageFromEncoded(
          Skia.Data.fromBytes(new Uint8Array(from)),
        );
  if (!whole) throw new Error('the photo can’t be read');
  const image = resized(whole, LONGEST);
  whole.dispose();
  return { image, width: image.width(), height: image.height() };
}

/** The book's corners, or null when the app isn't sure of them. */
export function findBook(photo: BookPhoto, frame: Quad): Quad | null {
  try {
    const small = resized(photo.image, SEARCHED);
    const data = pixelsOf(small);
    const [width, height] = [small.width(), small.height()];
    small.dispose();
    if (data.length < width * height * 4) return null;
    return findCorners({ data, width, height }, frame);
  } catch (error) {
    // The corners can still be placed by hand.
    console.warn('[bookPhoto]', error);
    return null;
  }
}

/** What is inside the four corners, laid flat, as a JPEG `data:` URI. */
export function straighten(
  photo: BookPhoto,
  quad: Quad,
  most?: { width: number; height: number },
): string {
  const { width, height } = straightSize(quad, photo.width, photo.height, most);
  const matrix = mapping(
    quad.map((v, i) => v * (i % 2 ? photo.height : photo.width)),
    [0, 0, width, 0, width, height, 0, height],
  );
  if (!matrix) throw new Error('the corners make no shape');
  const flat = painted(width, height, 1, canvas => {
    canvas.concat(Skia.Matrix(matrix));
    canvas.drawImageOptions(
      photo.image,
      0,
      0,
      FilterMode.Linear,
      MipmapMode.Linear,
    );
  });
  const jpeg = flat.encodeToBase64(ImageFormat.JPEG, QUALITY);
  flat.dispose();
  return `data:image/jpeg;base64,${jpeg}`;
}

/** A picture of another kind, such as WebP, as a JPEG; null when it can't be read. */
export function asJpeg(uri: string): string | null {
  try {
    const image = decoded(uri);
    if (!image) return null;
    const jpeg = image.encodeToBase64(ImageFormat.JPEG, QUALITY);
    image.dispose();
    return jpeg ? `data:image/jpeg;base64,${jpeg}` : null;
  } catch {
    return null;
  }
}

/** Whether two kept pictures show the same cover, by a small copy of each. */
export function samePicture(a: string, b: string): boolean {
  const small = (uri: string) => {
    const image = decoded(uri);
    if (!image) return [];
    const tiny = painted(16, 24, 1, canvas =>
      canvas.drawImageRectOptions(
        image,
        Skia.XYWHRect(0, 0, image.width(), image.height()),
        Skia.XYWHRect(0, 0, 16, 24),
        FilterMode.Linear,
        MipmapMode.Linear,
      ),
    );
    const pixels = pixelsOf(tiny);
    image.dispose();
    tiny.dispose();
    return pixels;
  };
  try {
    return alike(small(a), small(b));
  } catch {
    return false;
  }
}

/** How large a kept picture is, or null when it can't be read. */
export function sizeOf(
  uri: string | null,
): { width: number; height: number } | null {
  try {
    const image = decoded(uri);
    if (!image) return null;
    const size = { width: image.width(), height: image.height() };
    image.dispose();
    return size;
  } catch {
    return null;
  }
}
