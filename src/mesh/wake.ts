// SPDX-License-Identifier: AGPL-3.0-or-later
import { registerMeshWakeTask } from '@offline-protocol/mesh-sdk';

/**
 * Android only: runs `task` when the system has killed the app and its keep-alive starts JavaScript
 * again. The task has 60 seconds. Whatever stores incoming messages must be listening before it
 * starts the mesh, because the SDK tells a sender a message arrived before the app has seen it.
 */
export function onMeshWake(task: () => Promise<void>): void {
  registerMeshWakeTask(task);
}
