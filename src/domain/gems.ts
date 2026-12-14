// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial's gems: the tabs you have earned, in the order you chose. Log, Circles, People and Me are there
 * from the start; the rest are earned as you use the app, and stay once earned.
 */

export type GemId = 'circles' | 'log' | 'events' | 'people' | 'me';

export interface Gem {
  id: GemId;
  /** The tab it opens. */
  route: 'Circles' | 'Log' | 'Events' | 'Messages' | 'Me';
  /** Earned from the start. */
  always: boolean;
  /** How to earn it, shown while it is locked. */
  hint: string;
}

/** Every gem, in the dial's default order. */
export const GEMS: readonly Gem[] = [
  { id: 'log', route: 'Log', always: true, hint: '' },
  { id: 'circles', route: 'Circles', always: true, hint: '' },
  // The id stays 'people': it is stored in kv and in Bloom keys. Only the tab became Messages.
  { id: 'people', route: 'Messages', always: true, hint: '' },
  {
    id: 'events',
    route: 'Events',
    always: false,
    hint: 'Earned once you are in a circle with someone else, or someone invites you to a meetup.',
  },
  { id: 'me', route: 'Me', always: true, hint: '' },
];

const IDS = GEMS.map(g => g.id);

export const isGemId = (value: unknown): value is GemId =>
  typeof value === 'string' && (IDS as string[]).includes(value);

/** What the phone knows that earns gems. */
export interface GemFacts {
  /** In a circle with at least one other member. */
  inSharedCircle: boolean;
  /** A meetup hosted by someone else has reached this phone. */
  meetupFromSomeoneElse: boolean;
}

/** The gems earned now, with those earned before, in the default order. */
export function earnedGems(facts: GemFacts, before: GemId[]): GemId[] {
  const earned = new Set<GemId>(before);
  for (const gem of GEMS) if (gem.always) earned.add(gem.id);
  if (facts.inSharedCircle || facts.meetupFromSomeoneElse) earned.add('events');
  return IDS.filter(id => earned.has(id));
}

export function newlyEarned(before: GemId[], after: GemId[]): GemId[] {
  return after.filter(id => !before.includes(id));
}

/** Your choices on Me → Dial. */
export interface DialPrefs {
  /** The order you chose; gems missing from it follow in the default order. */
  order: GemId[];
  hidden: GemId[];
}

export const NO_PREFS: DialPrefs = { order: [], hidden: [] };

/** The gems on the dial: earned, not hidden (Me can't be), in your order. */
export function dialGems(earned: GemId[], prefs: DialPrefs): GemId[] {
  const ordered = [
    ...prefs.order.filter(id => earned.includes(id)),
    ...IDS.filter(id => earned.includes(id) && !prefs.order.includes(id)),
  ];
  const unique = ordered.filter((id, i) => ordered.indexOf(id) === i);
  return unique.filter(id => id === 'me' || !prefs.hidden.includes(id));
}

/** The full order with one gem moved up (-1) or down (+1). */
export function moveGem(order: GemId[], id: GemId, delta: -1 | 1): GemId[] {
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

export function parseGemList(raw: string | null): GemId[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isGemId) : [];
  } catch {
    return [];
  }
}

export function parsePrefs(raw: string | null): DialPrefs {
  if (!raw) return NO_PREFS;
  try {
    const value = JSON.parse(raw) as { order?: unknown; hidden?: unknown };
    return {
      order: Array.isArray(value.order) ? value.order.filter(isGemId) : [],
      hidden: Array.isArray(value.hidden) ? value.hidden.filter(isGemId) : [],
    };
  } catch {
    return NO_PREFS;
  }
}
