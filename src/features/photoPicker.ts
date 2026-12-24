// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A photo chosen from the phone's own library, whole, as a JPEG data URI: for a book's cover or a
 * side of your copy, whose corners are placed next (`scan/PhotographBook`, 1.2). The camera is the
 * app's own. Never a profile picture (1.1).
 */
import ImagePicker from 'react-native-image-crop-picker';

/** The longest side handed over: a large photo would take long to open, and no more is used. */
const LONGEST = 2400;

const OPTIONS = {
  mediaType: 'photo',
  cropping: false,
  compressImageMaxWidth: LONGEST,
  compressImageMaxHeight: LONGEST,
  compressImageQuality: 0.9,
  forceJpg: true,
  includeBase64: true,
  // iOS: the data comes back in memory, so no copy of the photo is left in the temp folder.
  writeTempFile: false,
  includeExif: false,
} as const;

/** Why a pick failed: cancelled by the person, access refused, or anything else. */
export function photoErrorCode(
  error: unknown,
): 'cancelled' | 'library' | 'other' {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  if (code === 'E_PICKER_CANCELLED') return 'cancelled';
  if (code === 'E_NO_LIBRARY_PERMISSION') return 'library';
  return 'other';
}

/** Resolves to the photo, or null when the person cancels. Other failures reject. */
export async function choosePhoto(): Promise<string | null> {
  try {
    const image = await ImagePicker.openPicker(OPTIONS);
    if (!image.data) return null;
    return `data:${image.mime || 'image/jpeg'};base64,${image.data}`;
  } catch (error) {
    if (photoErrorCode(error) === 'cancelled') return null;
    throw error;
  } finally {
    // Android keeps a copy in the app's cache: remove it, the data URI is all we use.
    ImagePicker.clean().catch(() => {});
  }
}
