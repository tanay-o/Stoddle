// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useRef } from 'react';
import { NitroModules } from 'react-native-nitro-modules';
import type { CameraOutput } from 'react-native-vision-camera';

import type { CodeReaderFactory } from '../../../modules/barcode/src/CodeReaderFactory.nitro';
import type { CodeKind, OnFrame } from './qrOutput';

let factory: CodeReaderFactory | null = null;

/** Android: ZXing (`modules/barcode`), because Vision Camera's core only reads codes on iOS. */
export function useQrOutput(
  onFrame: OnFrame,
  onError: (message: string) => void,
  kind: CodeKind,
): CameraOutput {
  const latest = useRef({ onFrame, onError });
  latest.current = { onFrame, onError };
  return useMemo(() => {
    factory ??=
      NitroModules.createHybridObject<CodeReaderFactory>('CodeReaderFactory');
    return factory.createOutput({
      format: kind,
      onFrame: report => latest.current.onFrame(report),
      onError: message => latest.current.onError(message),
    });
  }, [kind]);
}
