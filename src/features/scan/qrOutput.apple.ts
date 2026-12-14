// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback } from 'react';
import { isScannedCode, useObjectOutput } from 'react-native-vision-camera';
import type { CameraOutput, ScannedObject, ScannedObjectType } from 'react-native-vision-camera';

import type { CodeKind } from './qrOutput';

const TYPES: Record<CodeKind, ScannedObjectType[]> = { qr: ['qr'], isbn: ['ean-13'] };

/** iOS uses the system's own detector through Vision Camera's core. */
export function useQrOutput(
  onCode: (code: string | undefined) => void,
  _onError: (message: string) => void,
  kind: CodeKind = 'qr',
): CameraOutput {
  const onObjectsScanned = useCallback(
    (objects: ScannedObject[]) => {
      const code = objects.find(isScannedCode);
      if (code) onCode(code.value);
    },
    [onCode],
  );
  return useObjectOutput({ types: TYPES[kind], onObjectsScanned });
}
