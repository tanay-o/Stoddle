// SPDX-License-Identifier: AGPL-3.0-or-later
import { Platform } from 'react-native';

import { syncProblemText } from '../domain/syncHealth';
import { toMeshError } from '../mesh/MeshError';
import type { MeshErrorCode } from '../mesh/MeshError';
import { currentSyncProblem } from '../stores/syncHealth';

const TEXT: Record<MeshErrorCode, string> = {
  NOT_ADMIN: 'Only an admin of this circle can do that.',
  CIRCLE_FULL: 'This circle already has 50 members.',
  SESSION_NOT_READY:
    "Your phones haven't found each other yet. Stay close and try again.",
  DOC_TOO_LARGE: 'This circle has grown too big to pass between phones.',
  BLUETOOTH_DENIED: 'Stoddle needs Bluetooth to find phones nearby.',
  UNKNOWN: "That didn't work. Try again.",
};

/** SESSION_NOT_READY while sync itself is down: it isn't about the other phone. */
export const SYNC_NOT_RUNNING = syncProblemText('not_running', 'ios').error;

/**
 * An action that failed for want of sync names what stands in its way (Bluetooth off, access off,
 * sync down), not the other phone.
 */
export function meshErrorText(error: unknown): string {
  const { code } = toMeshError(error);
  if (code === 'SESSION_NOT_READY' || code === 'BLUETOOTH_DENIED') {
    const problem = currentSyncProblem();
    if (problem) return syncProblemText(problem, Platform.OS).error;
  }
  return TEXT[code];
}

export { shortAddress } from '../domain/docs';
