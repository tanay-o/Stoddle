// SPDX-License-Identifier: AGPL-3.0-or-later
import type { CameraOutput } from 'react-native-vision-camera';
import { useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner';
import type { TargetBarcodeFormat } from 'react-native-vision-camera-barcode-scanner';

import type { CodeKind } from './qrOutput';

const FORMATS: Record<CodeKind, TargetBarcodeFormat[]> = {
  qr: ['qr-code'],
  isbn: ['ean-13'],
};

/** Android has no scanner in Vision Camera's core, so it uses the ML Kit package. */
export function useQrOutput(
  onCode: (code: string | undefined) => void,
  onError: (message: string) => void,
  kind: CodeKind = 'qr',
): CameraOutput {
  return useBarcodeScannerOutput({
    barcodeFormats: FORMATS[kind],
    onBarcodeScanned(barcodes) {
      onCode(barcodes[0]?.rawValue);
    },
    onError(error) {
      onError(error.message);
    },
  });
}
