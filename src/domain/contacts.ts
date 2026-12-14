// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Who New message offers (1.0.0): everyone this phone has met, in sections. On All, each person
 * appears once, in the first section that fits: Nearby now → Friends → In your circles → Met
 * before. Nearby shows who is here now and who was seen in the last week; Friends only active
 * friends; Circles one section per circle. Blocked people and yourself are left out.
 */

import { shortAddress } from './docs';
import { friendState } from './friends';
import type { Friend } from './friends';
import { filterPeople, knownName } from './people';
import type { Person } from './people';

export type ContactTab = 'all' | 'nearby' | 'friends' | 'circles';
export type SectionKey = 'nearby' | 'recent' | 'friends' | 'circles' | 'met';

export interface ContactRow {
  address: string;
  title: string;
  subtitle: string;
  nearby: boolean;
}

export interface ContactSection {
  key: SectionKey;
  title: string;
  rows: ContactRow[];
}

export interface ContactInput {
  people: Person[];
  /** Addresses linked over Bluetooth right now. */
  present: string[];
  friends: Friend[];
  /** Address → names of the circles you share with them. */
  circlesOf: Map<string, string[]>;
  blocked: string[];
  me: string | null;
  query: string;
  tab: ContactTab;
  now: number;
}

/** "Seen nearby lately" reaches back this far. */
export const RECENT_NEARBY_MS = 7 * 86_400_000;

/** "In Sunday Readers · 3 times nearby": how you know someone. */
export function howYouKnow(person: Person, circles: string[]): string[] {
  return [
    circles.length > 0 ? `In ${circles.join(', ')}` : null,
    person.lastMessage !== null ? 'Messaged you' : null,
    person.nearCount === 1
      ? 'Nearby once'
      : person.nearCount > 1
      ? `Nearby ${person.nearCount} times`
      : null,
  ].filter((line): line is string => line !== null);
}

const TITLES: Record<Exclude<SectionKey, 'circles'>, string> = {
  nearby: 'Nearby now',
  recent: 'Seen nearby lately',
  friends: 'Friends',
  met: 'Met before',
};

export function contactSections(input: ContactInput): ContactSection[] {
  const { present, circlesOf, blocked, me, now } = input;
  const left = (address: string) => address === me || blocked.includes(address);

  // Everyone to consider: the people this phone keeps, and phones here now it hasn't kept yet.
  const known = new Set(input.people.map(p => p.address));
  const stubs: Person[] = present
    .filter(address => !known.has(address))
    .map(address => ({
      address,
      name: null,
      look: { symbol: null, colour: null },
      about: '',
      firstSeen: now,
      lastNear: now,
      nearCount: 1,
      lastMessage: null,
    }));
  const everyone = filterPeople(
    [...input.people, ...stubs].filter(p => !left(p.address)),
    'all',
    input.query,
    () => true,
  );

  const here = new Set(present);
  const friends = new Set(
    input.friends
      .filter(f => friendState(f, now) === 'active')
      .map(f => f.address),
  );
  const circles = (address: string) => circlesOf.get(address) ?? [];

  const row = (person: Person, subtitle: string): ContactRow => ({
    address: person.address,
    title:
      knownName(person) ?? `Someone nearby · ${shortAddress(person.address)}`,
    subtitle,
    nearby: here.has(person.address),
  });
  const nearbyRow = (p: Person) =>
    row(p, friends.has(p.address) ? 'Nearby now · friend' : 'Nearby now');
  const metRow = (p: Person) =>
    row(p, howYouKnow(p, circles(p.address)).join(' · '));

  let sections: ContactSection[];
  switch (input.tab) {
    case 'nearby': {
      const recent = (p: Person) =>
        !here.has(p.address) &&
        p.lastNear !== null &&
        now - p.lastNear <= RECENT_NEARBY_MS;
      sections = [
        {
          key: 'nearby',
          title: TITLES.nearby,
          rows: everyone.filter(p => here.has(p.address)).map(nearbyRow),
        },
        {
          key: 'recent',
          title: TITLES.recent,
          rows: everyone.filter(recent).map(metRow),
        },
      ];
      break;
    }
    case 'friends':
      sections = [
        {
          key: 'friends',
          title: TITLES.friends,
          rows: everyone
            .filter(p => friends.has(p.address))
            .map(p => row(p, 'Friends')),
        },
      ];
      break;
    case 'circles': {
      const names = [...new Set([...circlesOf.values()].flat())].sort((a, b) =>
        a.localeCompare(b),
      );
      sections = names.map(name => ({
        key: 'circles' as const,
        title: name,
        rows: everyone
          .filter(p => circles(p.address).includes(name))
          .map(p => row(p, circles(p.address).join(', '))),
      }));
      break;
    }
    default: {
      const placed = new Set<string>();
      const take = (fits: (p: Person) => boolean) =>
        everyone
          .filter(p => !placed.has(p.address) && fits(p))
          .map(p => {
            placed.add(p.address);
            return p;
          });
      sections = [
        {
          key: 'nearby',
          title: TITLES.nearby,
          rows: take(p => here.has(p.address)).map(nearbyRow),
        },
        {
          key: 'friends',
          title: TITLES.friends,
          rows: take(p => friends.has(p.address)).map(p => row(p, 'Friends')),
        },
        {
          key: 'circles',
          title: 'In your circles',
          rows: take(p => circles(p.address).length > 0).map(p =>
            row(p, circles(p.address).join(', ')),
          ),
        },
        { key: 'met', title: TITLES.met, rows: take(() => true).map(metRow) },
      ];
    }
  }
  return sections.filter(s => s.rows.length > 0);
}
