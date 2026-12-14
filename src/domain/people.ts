// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * People: everyone this phone has crossed paths with. Circle mates, people who messaged you, and
 * phones seen nearby, kept on this phone only. A stranger nearby has no name, only an address.
 */

import type { ProfileLook } from './profile';

export interface Person {
  address: string;
  /** From a circle or a connection request; null for a stranger. */
  name: string | null;
  /** The symbol and colour they chose, as their circles last showed them. */
  look: ProfileLook;
  /** Their one line About, '' when none. */
  about: string;
  firstSeen: number;
  /** When their phone was last nearby, or null. */
  lastNear: number | null;
  /** How many times their phone has come nearby. */
  nearCount: number;
  /** When their last message reached you, or null. */
  lastMessage: number | null;
  /** The name they said hello with nearby (0.12.0, Visible nearby), or null. */
  nearbyName?: string | null;
  /** The emoji and colour of that hello. */
  nearbyLook?: ProfileLook | null;
}

export type PeopleFilter = 'all' | 'circles' | 'messaged' | 'nearby';

/** A phone that stays nearby is written down at most this often. */
export const NEAR_THROTTLE_MS = 5 * 60_000;

/** The last time you met in any way. */
export function lastMet(person: Person): number {
  return Math.max(
    person.firstSeen,
    person.lastNear ?? 0,
    person.lastMessage ?? 0,
  );
}

export function personTitle(
  person: Pick<Person, 'name' | 'nearbyName'>,
): string {
  return person.name ?? person.nearbyName ?? 'Someone nearby';
}

/** A name to show: from a circle or friendship first, else what they said hello with. */
export function knownName(
  person: Pick<Person, 'name' | 'nearbyName'> | undefined,
): string | null {
  return person?.name ?? person?.nearbyName ?? null;
}

const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * The people a filter shows, matching the search, most recently met first. `inCircle` says who
 * shares a circle with you now.
 */
export function filterPeople(
  people: Person[],
  filter: PeopleFilter,
  query: string,
  inCircle: (address: string) => boolean,
): Person[] {
  const q = fold(query.trim());
  return people
    .filter(person => {
      switch (filter) {
        case 'circles':
          return inCircle(person.address);
        case 'messaged':
          return person.lastMessage !== null;
        case 'nearby':
          return person.lastNear !== null;
        default:
          return true;
      }
    })
    .filter(
      person =>
        q === '' ||
        fold(person.name ?? person.nearbyName ?? '').includes(q) ||
        fold(person.address).includes(q),
    )
    .sort(
      (a, b) => lastMet(b) - lastMet(a) || a.address.localeCompare(b.address),
    );
}

/** Whether a phone seen nearby again is written down now. */
export function shouldRecordNear(
  lastWritten: number | undefined,
  now: number,
): boolean {
  return lastWritten === undefined || now - lastWritten >= NEAR_THROTTLE_MS;
}

/** A name worth keeping: trimmed, not empty, at most 60 characters. */
export function cleanName(name: string | null | undefined): string | null {
  const text = (name ?? '').replace(/\s+/g, ' ').trim();
  return text === '' ? null : text.slice(0, 60);
}
