// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A photo picked from the photo library or taken with the camera, cropped and saved as a small
 * JPEG data URI: the profile photo (a circle, kept on this phone), a book's own cover (0.11.0,
 * portrait, for a book whose ISBN found none) or a circle's background (0.11.0, landscape).
 */
import ImagePicker from 'react-native-image-crop-picker';

export type PhotoSource = 'library' | 'camera';

/** About 256 × 256: sharp on Me's large avatar, a few tens of kilobytes. */
export const PHOTO_SIZE = 256;

/** What the photo is for: the shape it is cropped to and how large it is kept. */
export type PhotoShape = 'avatar' | 'cover' | 'background';

/**
 * Width and height kept for each shape. A cover matches Open Library's large covers; a background
 * is wide and soft behind text, so it stays small enough to share with a circle (0.11.0).
 */
export const PHOTO_SHAPES: Record<
  PhotoShape,
  { width: number; height: number }
> = {
  avatar: { width: PHOTO_SIZE, height: PHOTO_SIZE },
  cover: { width: 600, height: 900 },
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

function optionsFor(shape: PhotoShape) {
  const { width, height } = PHOTO_SHAPES[shape];
  return {
    ...BASE,
    width,
    height,
    cropperCircleOverlay: shape === 'avatar',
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
 * Opens the library or the camera, then the crop for `shape` (a circle for the profile photo).
 * Resolves to the photo as a JPEG data URI, or null when the person cancels. Other failures (a
 * permission refused) reject.
 */
export async function choosePhoto(
  source: PhotoSource,
  shape: PhotoShape = 'avatar',
): Promise<string | null> {
  const options = optionsFor(shape);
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
