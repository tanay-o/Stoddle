// SPDX-License-Identifier: AGPL-3.0-or-later
import { ITEMS_COLLECTION, RESPONSES_COLLECTION, parseRsvpKey } from './docs';
import { asJson, collection, isObject, unwrap } from './docJson';
import type { CircleEvent } from './types';

/** The `rsvp` doc's responses: RSVPs as text, check-in and check-in-open times as epoch ms. */
export type Responses = Record<string, string | number>;

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function toEvent(id: string, value: unknown): CircleEvent | null {
  if (!isObject(value)) return null;
  const {
    title,
    place,
    startsAt,
    endsAt,
    hostAddress,
    capacity,
    recurrence,
    cancelled,
  } = value;
  if (
    !isString(title) ||
    !isString(place) ||
    !isNumber(startsAt) ||
    !isNumber(endsAt) ||
    !isString(hostAddress)
  ) {
    return null;
  }
  const event: CircleEvent = { id, title, place, startsAt, endsAt, hostAddress };
  if (isNumber(capacity)) event.capacity = capacity;
  if (
    isObject(recurrence) &&
    isNumber(recurrence.everyDays) &&
    isString(recurrence.until)
  ) {
    event.recurrence = {
      everyDays: recurrence.everyDays,
      until: recurrence.until,
    };
  }
  if (cancelled === true) event.cancelled = true;
  return event;
}

/** Every readable event in a circle's `events` doc, from `docJson`. The map key is the event's id. */
export function eventsFromDoc(doc: unknown): CircleEvent[] {
  const items = collection(doc, ITEMS_COLLECTION);
  if (!isObject(items)) return [];
  const events: CircleEvent[] = [];
  for (const [id, value] of Object.entries(items)) {
    const event = toEvent(id, asJson(value));
    if (event) events.push(event);
  }
  return events;
}

/** A circle's `rsvp` doc, from `docJson`. Keys that don't parse and values of the wrong kind are dropped. */
export function responsesFromDoc(doc: unknown): Responses {
  const raw = collection(doc, RESPONSES_COLLECTION);
  const responses: Responses = {};
  if (!isObject(raw)) return responses;
  for (const [key, value] of Object.entries(raw)) {
    const parsed = parseRsvpKey(key);
    if (!parsed) continue;
    const plain = unwrap(value);
    if (parsed.checkIn || parsed.open) {
      if (isNumber(plain)) responses[key] = plain;
    } else if (plain === 'going' || plain === 'maybe' || plain === 'no') {
      responses[key] = plain;
    }
  }
  return responses;
}
