// SPDX-License-Identifier: AGPL-3.0-or-later
import { checkInKey, checkInOpenKey, parseRsvpKey, rsvpKey } from './docs';
import type { Responses } from './eventDocs';
import { NEAR_GRACE_MS } from './presence';
import type { CircleEvent } from './types';
import { addLocalDays, localDate } from './week';

const MAX_OCCURRENCES = 1000; // events arrive from other phones, so bound the expansion
/** Event mode starts this long before an occurrence and runs until it ends. */
export const EVENT_MODE_LEAD_MS = 30 * 60_000;
/** How many coming occurrences of one repeating event the Events list shows. */
const UPCOMING_PER_EVENT = 3;

export interface Occurrence {
  n: number;
  startsAt: number;
  endsAt: number;
}

export function listOccurrences(
  event: CircleEvent,
  timeZone: string,
): Occurrence[] {
  const first: Occurrence = {
    n: 0,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
  };
  const { recurrence } = event;
  if (!recurrence || recurrence.everyDays < 1) return [first];

  const duration = event.endsAt - event.startsAt;
  const occurrences: Occurrence[] = [];
  for (let n = 0; n < MAX_OCCURRENCES; n++) {
    const startsAt = addLocalDays(
      event.startsAt,
      n * recurrence.everyDays,
      timeZone,
    );
    if (localDate(startsAt, timeZone) > recurrence.until) break;
    occurrences.push({ n, startsAt, endsAt: startsAt + duration });
  }
  return occurrences;
}

export function inEventMode(occurrence: Occurrence, now: number): boolean {
  return (
    now >= occurrence.startsAt - EVENT_MODE_LEAD_MS && now <= occurrence.endsAt
  );
}

/** True while the host has check-in open for this occurrence. Only the host's own key counts. */
export function isCheckInOpen(
  responses: Responses,
  event: CircleEvent,
  n: number,
): boolean {
  const opened = responses[checkInOpenKey(event.id, n, event.hostAddress)];
  return typeof opened === 'number' && opened > 0;
}

export type CheckInStatus =
  | 'cancelled'
  | 'checked_in'
  | 'not_started'
  | 'ended'
  | 'not_open'
  | 'host_away'
  | 'ready';

export interface CheckInContext {
  now: number;
  /** From `hostNearAt`: when the host's phone was last linked to this one. */
  hostNearAt: number | null;
  responses: Responses;
  /** This phone's address. The host never needs to be near themselves. */
  me: string;
}

/** Where a member stands with checking in to one occurrence, so the screen can say what's missing. */
export function checkInStatus(
  event: CircleEvent,
  n: number,
  { now, hostNearAt, responses, me }: CheckInContext,
  timeZone: string,
): CheckInStatus {
  if (event.cancelled) return 'cancelled';
  if (typeof responses[checkInKey(event.id, n, me)] === 'number')
    return 'checked_in';
  const occurrence = listOccurrences(event, timeZone).find(o => o.n === n);
  if (!occurrence || now > occurrence.endsAt) return 'ended';
  if (now < occurrence.startsAt) return 'not_started';
  if (!isCheckInOpen(responses, event, n)) return 'not_open';
  if (me === event.hostAddress) return 'ready';
  if (hostNearAt === null || now - hostNearAt > NEAR_GRACE_MS)
    return 'host_away';
  return 'ready';
}

/** Members checked in to one occurrence, earliest first. */
export function checkedIn(
  responses: Responses,
  eventId: string,
  n: number,
): { address: string; at: number }[] {
  const list: { address: string; at: number }[] = [];
  for (const [key, value] of Object.entries(responses)) {
    const parsed = parseRsvpKey(key);
    if (
      !parsed?.checkIn ||
      parsed.eventId !== eventId ||
      parsed.n !== n ||
      typeof value !== 'number'
    )
      continue;
    list.push({ address: parsed.address, at: value });
  }
  return list.sort((a, b) => a.at - b.at || (a.address < b.address ? -1 : 1));
}

/** How many occurrences a member has checked in to, across a circle's events. */
export function eventsAttended(responses: Responses, address: string): number {
  let count = 0;
  for (const [key, value] of Object.entries(responses)) {
    const parsed = parseRsvpKey(key);
    if (
      parsed?.checkIn &&
      parsed.address === address &&
      typeof value === 'number'
    )
      count++;
  }
  return count;
}

export function rsvpCounts(
  responses: Responses,
  eventId: string,
  n: number,
): { going: number; maybe: number; no: number } {
  const counts = { going: 0, maybe: 0, no: 0 };
  for (const [key, value] of Object.entries(responses)) {
    const parsed = parseRsvpKey(key);
    if (
      !parsed ||
      parsed.checkIn ||
      parsed.open ||
      parsed.eventId !== eventId ||
      parsed.n !== n
    )
      continue;
    if (value === 'going' || value === 'maybe' || value === 'no')
      counts[value]++;
  }
  return counts;
}

export function canRsvpGoing(
  event: CircleEvent,
  n: number,
  responses: Responses,
  address: string,
): boolean {
  if (event.capacity === undefined) return true;
  if (responses[rsvpKey(event.id, n, address)] === 'going') return true;
  return rsvpCounts(responses, event.id, n).going < event.capacity;
}

export interface UpcomingItem {
  circleId: string;
  event: CircleEvent;
  occurrence: Occurrence;
}

/**
 * Occurrences that haven't ended, from every circle, soonest first: at most the next 3 of a
 * repeating event, and only the next one of a cancelled event so members see it was called off.
 */
export function upcomingOccurrences(
  circles: { circleId: string; events: CircleEvent[] }[],
  now: number,
  timeZone: string,
): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  for (const { circleId, events } of circles) {
    for (const event of events) {
      const coming = listOccurrences(event, timeZone).filter(
        o => o.endsAt >= now,
      );
      const keep = event.cancelled ? 1 : UPCOMING_PER_EVENT;
      for (const occurrence of coming.slice(0, keep))
        items.push({ circleId, event, occurrence });
    }
  }
  return items.sort(
    (a, b) =>
      a.occurrence.startsAt - b.occurrence.startsAt ||
      compare(a.circleId, b.circleId) ||
      compare(a.event.id, b.event.id) ||
      a.occurrence.n - b.occurrence.n,
  );
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Whether an edit must start a new series. The spec keys RSVPs by occurrence index, so a repeat
 * whose start or interval changes gets a new id, and the old indexes keep their meaning.
 */
export function isSeriesChange(before: CircleEvent, after: CircleEvent): boolean {
  if (!before.recurrence) return false;
  return (
    before.startsAt !== after.startsAt ||
    before.recurrence.everyDays !== after.recurrence?.everyDays
  );
}

/** The old series after a series change: it ends at its last started meetup, or is cancelled if none started. */
export function endSeries(
  event: CircleEvent,
  now: number,
  timeZone: string,
): CircleEvent {
  const started = listOccurrences(event, timeZone).filter(
    o => o.startsAt <= now,
  );
  const last = started[started.length - 1];
  if (!last || !event.recurrence) return { ...event, cancelled: true };
  return {
    ...event,
    recurrence: {
      ...event.recurrence,
      until: localDate(last.startsAt, timeZone),
    },
  };
}
