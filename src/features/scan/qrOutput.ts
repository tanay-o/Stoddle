// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';
import type { CameraOutput } from 'react-native-vision-camera';

/** What the camera looks for: circle and invite QR codes, or a book's EAN-13 barcode. */
export type CodeKind = 'qr' | 'isbn';

/** What one camera frame showed. */
export interface ScanFrame {
  /** Every code in view. */
  codes: string[];
  /** How sharp and how light (0 to 1) the frame is, where the phone's reader can tell. */
  sharpness: number | null;
  brightness: number | null;
}

export type OnFrame = (frame: ScanFrame) => void;

type UseQrOutput = (
  onFrame: OnFrame,
  onError: (message: string) => void,
  kind: CodeKind,
) => CameraOutput;

// Only the file for this platform runs: ZXing is not linked on iOS, which has its own reader.
export const useQrOutput: UseQrOutput =
  Platform.OS === 'ios'
    ? require('./qrOutput.apple').useQrOutput
    : require('./qrOutput.zxing').useQrOutput;
