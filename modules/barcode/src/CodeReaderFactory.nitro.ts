// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The native side of the Android code reader (1.1). After changing this file, run
 * `npx nitrogen@0.37.2` in `modules/barcode` and commit what it writes to `nitrogen/generated`.
 */
import type { HybridObject } from 'react-native-nitro-modules';
import type { CameraOutput } from 'react-native-vision-camera';

/** What to look for: circle and invite QR codes, or a book's EAN-13 barcode. */
export type CodeFormat = 'qr' | 'isbn';

/** What one camera frame showed. */
export interface FrameReport {
  /** The text of every code in view; empty when there is none. */
  codes: string[];
  /** How sharp the middle of the frame is: low when blurred. The scale is the reader's own. */
  sharpness: number;
  /** How light the middle of the frame is, 0 (black) to 1 (white). */
  brightness: number;
}

export interface CodeReaderOptions {
  format: CodeFormat;
  /** Called for each frame with a code in it, and a few times a second without one. */
  onFrame: (report: FrameReport) => void;
  onError: (message: string) => void;
}

export interface CodeReaderFactory extends HybridObject<{ android: 'kotlin' }> {
  createOutput(options: CodeReaderOptions): CameraOutput;
}
