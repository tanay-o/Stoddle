// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ChatStatus } from '../mesh/MeshService';

/** How long a status for an id nobody has claimed is kept (2026-12-05). */
export const EARLY_STATUS_MS = 5 * 60_000;

/**
 * Statuses that arrived before the send returned the id they refer to. Ids that are never
 * claimed (a hello, a friend or loan signal) expire, so the map doesn't grow for good.
 */
export class EarlyStatuses {
  private readonly held = new Map<string, { status: ChatStatus; at: number }>();

  /** Keeps the most telling status for an id: a plain Sent never replaces another. */
  hold(id: string, status: ChatStatus, now = Date.now()): void {
    for (const [key, entry] of this.held)
      if (now - entry.at > EARLY_STATUS_MS) this.held.delete(key);
    if (status === 'sent' && this.held.has(id)) return;
    this.held.set(id, { status, at: now });
  }

  /** The held status for an id, taken out. */
  take(id: string): ChatStatus | undefined {
    const entry = this.held.get(id);
    this.held.delete(id);
    return entry?.status;
  }

  get size(): number {
    return this.held.size;
  }

  clear(): void {
    this.held.clear();
  }
}
