// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';
import type { CameraOutput } from 'react-native-vision-camera';

/** What the camera looks for: circle and invite QR codes, or a book's EAN-13 barcode. */
export type CodeKind = 'qr' | 'isbn';

type UseQrOutput = (
  onCode: (code: string | undefined) => void,
  onError: (message: string) => void,
  kind: CodeKind,
) => CameraOutput;

// Only the file for this platform runs. The ML Kit package is not linked on iOS,
// because it would stop the app building for Apple Silicon simulators.
export const useQrOutput: UseQrOutput =
  Platform.OS === 'ios' ? require('./qrOutput.apple').useQrOutput : require('./qrOutput.mlkit').useQrOutput;
