// SPDX-License-Identifier: AGPL-3.0-or-later
/** Painting pictures in memory with Skia, and reading them (1.2): `bookSkin` and `bookPhoto`. */
import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import type { SkCanvas, SkImage } from '@shopify/react-native-skia';

/** Paints a picture `wide` × `tall` points, `scale` pixels to a point. */
export function painted(
  wide: number,
  tall: number,
  scale: number,
  paint: (canvas: SkCanvas) => void,
): SkImage {
  const surface = Skia.Surface.Make(
    Math.ceil(wide * scale),
    Math.ceil(tall * scale),
  );
  if (!surface) throw new Error('no surface to paint on');
  const canvas = surface.getCanvas();
  canvas.scale(scale, scale);
  paint(canvas);
  surface.flush();
  return surface.makeImageSnapshot();
}

/** The picture in a `data:` URI, or null when it can't be read. */
export function decoded(uri: string | null): SkImage | null {
  if (!uri) return null;
  const data = Skia.Data.fromBase64(uri.slice(uri.indexOf(',') + 1));
  return Skia.Image.MakeImageFromEncoded(data);
}

/** A picture's pixels as red, green, blue and alpha. Left to itself Skia gives an iPhone blue first. */
export function pixelsOf(image: SkImage): ArrayLike<number> {
  return (
    image.readPixels(0, 0, {
      width: image.width(),
      height: image.height(),
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Premul,
    }) ?? []
  );
}
