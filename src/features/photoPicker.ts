// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A photo picked from the photo library or taken with the camera, cropped and saved as a small
 * JPEG data URI: a book's own cover (0.11.0, portrait, for a book whose ISBN found none), the front,
 * spine and back of your copy (1.2), or a circle's background (0.11.0, landscape). Never a profile
 * picture (1.1).
 */
import ImagePicker from 'react-native-image-crop-picker';

export type PhotoSource = 'library' | 'camera';

/** What the photo is for: the shape it is cropped to and how large it is kept. */
export type PhotoShape = 'cover' | 'spine' | 'background';

/**
 * Width and height kept for each shape. A cover matches Open Library's large covers; a background
 * is wide and soft behind text, so it stays small enough to share with a circle (0.11.0).
 */
export const PHOTO_SHAPES: Record<
  PhotoShape,
  { width: number; height: number }
> = {
  cover: { width: 600, height: 900 },
  // The most it keeps: a spine's crop is free, since a thin book's is far narrower (1.2).
  spine: { width: 240, height: 900 },
  background: { width: 1000, height: 640 },
};

const BASE = {
  mediaType: 'photo',
  cropping: true,
  compressImageQuality: 0.8,
  forceJpg: true,
  includeBase64: true,
  // iOS: the data comes back in memory, so no copy of the photo is left in the temp folder.
  writeTempFile: false,
  includeExif: false,
  cropperToolbarTitle: 'Move and scale',
} as const;

function optionsFor(shape: PhotoShape, title?: string) {
  const { width, height } = PHOTO_SHAPES[shape];
  return {
    ...BASE,
    ...(title && { cropperToolbarTitle: title }),
    ...(shape === 'spine' && { freeStyleCropEnabled: true }),
    width,
    height,
    compressImageMaxWidth: width,
    compressImageMaxHeight: height,
  };
}

/** Why a pick failed: cancelled by the person, a permission refused, or anything else. */
export function photoErrorCode(
  error: unknown,
): 'cancelled' | 'camera' | 'library' | 'other' {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  if (code === 'E_PICKER_CANCELLED') return 'cancelled';
  if (code === 'E_NO_CAMERA_PERMISSION') return 'camera';
  if (code === 'E_NO_LIBRARY_PERMISSION') return 'library';
  return 'other';
}

/**
 * Opens the library or the camera, then the crop for `shape`, with `title` over it when given.
 * Resolves to the photo as a JPEG data URI, or null when the person cancels. Other failures (a
 * permission refused) reject.
 */
export async function choosePhoto(
  source: PhotoSource,
  shape: PhotoShape,
  title?: string,
): Promise<string | null> {
  const options = optionsFor(shape, title);
  try {
    const image =
      source === 'camera'
        ? await ImagePicker.openCamera(options)
        : await ImagePicker.openPicker(options);
    if (!image.data) return null;
    return `data:${image.mime || 'image/jpeg'};base64,${image.data}`;
  } catch (error) {
    if (photoErrorCode(error) === 'cancelled') return null;
    throw error;
  } finally {
    // Android keeps the crop in the app's cache: remove it, the data URI is all we keep.
    ImagePicker.clean().catch(() => {});
  }
}
