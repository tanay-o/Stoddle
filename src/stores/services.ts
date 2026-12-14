// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Db } from '../data/schema';
import type { MeshService } from '../mesh/MeshService';
import type { Notifier } from '../notify/Notifier';

export interface Services {
  mesh: MeshService;
  db: Promise<Db>;
  /** Absent in tests that have nothing to do with notifications. */
  notifier?: Notifier;
}

let current: Services | null = null;

export function configureServices(next: Services): void {
  current = next;
}

export function services(): Services {
  if (!current) throw new Error('configureServices has not been called');
  return current;
}
