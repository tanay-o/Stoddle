// SPDX-License-Identifier: AGPL-3.0-or-later

/** How long a phone still counts as near after its link drops. */
export const NEAR_GRACE_MS = 5 * 60_000;

export interface Presence {
  /** Addresses linked to this phone right now. */
  present: Iterable<string>;
  /** When each address was last lost, epoch ms. */
  lostAt: Record<string, number>;
}

/**
 * When `address` was last known to be near: `now` while linked, the moment it was lost for
 * 5 minutes after that, otherwise null. The SDK announces a neighbour once, when the link
 * comes up, so "linked now" is the signal, not a repeated sighting.
 */
export function hostNearAt(
  presence: Presence,
  address: string,
  now: number,
): number | null {
  for (const present of presence.present) {
    if (present === address) return now;
  }
  const lost = presence.lostAt[address];
  return lost !== undefined && now - lost <= NEAR_GRACE_MS ? lost : null;
}
