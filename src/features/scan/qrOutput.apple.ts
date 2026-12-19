// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback } from 'react';
import { isScannedCode, useObjectOutput } from 'react-native-vision-camera';
import type {
  CameraOutput,
  ScannedObject,
  ScannedObjectType,
} from 'react-native-vision-camera';

import type { CodeKind, OnFrame } from './qrOutput';

const TYPES: Record<CodeKind, ScannedObjectType[]> = {
  qr: ['qr'],
  isbn: ['ean-13'],
};

/** iOS uses the system's own detector through Vision Camera's core. It says nothing of blur. */
export function useQrOutput(
  onFrame: OnFrame,
  _onError: (message: string) => void,
  kind: CodeKind,
): CameraOutput {
  const onObjectsScanned = useCallback(
    (objects: ScannedObject[]) => {
      const codes = objects
        .filter(isScannedCode)
        .map(code => code.value)
        .filter((value): value is string => !!value);
      if (codes.length > 0)
        onFrame({ codes, sharpness: null, brightness: null });
    },
    [onFrame],
  );
  return useObjectOutput({ types: TYPES[kind], onObjectsScanned });
}
