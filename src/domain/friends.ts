// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Friends (0.10.0): people you add in person, for as many days as you choose. When the time is up
 * the friendship lapses; you renew it when you're together again. Every friendship comes up for
 * review at least every six months. Two phones agree through small signals sent as direct messages.
 */
import type { ShareCard } from './shareCard';

export const DAY_MS = 86_400_000;
export const FRIEND_DAYS = [1, 7, 30, 182] as const;
export const DEFAULT_FRIEND_DAYS = 30;
export const CUSTOM_DAYS_MAX = 365;
export const REVIEW_EVERY_DAYS = 182;

export type FriendState = 'pending_out' | 'pending_in' | 'active' | 'lapsed';

export interface Friend {
  address: string;
  /** Which of your profiles they know. */
  profileId: string;
  days: number;
  since: number;
  lapsesAt: number;
  lastReviewed: number;
  state: FriendState;
  /** Their card, as they last sent it. */
  card: ShareCard | null;
}

export function lapsesAt(since: number, days: number): number {
  return since + days * DAY_MS;
}

export function friendState(f: Friend, now: number): FriendState {
  if (f.state === 'active' && now >= f.lapsesAt) return 'lapsed';
  return f.state;
}

export function dueForReview(f: Friend, now: number): boolean {
  return (
    friendState(f, now) === 'active' &&
    now - f.lastReviewed >= REVIEW_EVERY_DAYS * DAY_MS
  );
}

export function renewed(f: Friend, days: number, now: number): Friend {
  return {
    ...f,
    days,
    since: now,
    lapsesAt: lapsesAt(now, days),
    lastReviewed: now,
    state: 'active',
  };
}

const NAMED: Record<number, string> = {
  1: '1 day',
  7: '1 week',
  30: '1 month',
  182: '6 months',
};

export function daysLabel(days: number): string {
  return NAMED[days] ?? `${days} days`;
}

/** Whole calendar days from `a` to `b` in the time zone. */
function calendarDays(a: number, b: number, timeZone: string): number {
  const ymd = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(ms);
    const get = (type: string) =>
      Number(parts.find(p => p.type === type)?.value);
    return Date.UTC(get('year'), get('month') - 1, get('day'));
  };
  return Math.round((ymd(b) - ymd(a)) / DAY_MS);
}

export function lapseLabel(at: number, now: number, timeZone: string): string {
  const date = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(at);
  if (at <= now) return `Ended ${date}`;
  const days = calendarDays(now, at, timeZone);
  if (days === 0) return 'Ends today';
  if (days === 1) return 'Ends tomorrow';
  return `Ends ${date}`;
}

/** A card in its member-doc form (see `cardToFields`). */
export type CardFields = Record<string, string>;

export type FriendSignal =
  | { rc: 'friend'; t: 'ask'; days: number; card: CardFields }
  | { rc: 'friend'; t: 'yes'; days: number; card: CardFields }
  | { rc: 'friend'; t: 'no' }
  | { rc: 'friend'; t: 'card'; card: CardFields }
  | { rc: 'friend'; t: 'renew'; days: number }
  | { rc: 'friend'; t: 'end' };

export function encodeFriendSignal(s: FriendSignal): string {
  return JSON.stringify(s);
}

function validDays(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= CUSTOM_DAYS_MAX
  );
}

function cardFields(value: unknown): CardFields | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return null;
  const out: CardFields = {};
  for (const [key, field] of Object.entries(value))
    if (typeof field === 'string') out[key] = field;
  return out;
}

/** A friend signal, or null for anything else (a chat message, or a malformed signal). */
export function decodeFriendSignal(body: string): FriendSignal | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const { rc, t, days, card } = parsed as Record<string, unknown>;
  if (rc !== 'friend') return null;
  switch (t) {
    case 'ask':
    case 'yes': {
      const fields = cardFields(card);
      return validDays(days) && fields ? { rc, t, days, card: fields } : null;
    }
    case 'card': {
      const fields = cardFields(card);
      return fields ? { rc, t, card: fields } : null;
    }
    case 'renew':
      return validDays(days) ? { rc, t, days } : null;
    case 'no':
    case 'end':
      return { rc, t };
    default:
      return null;
  }
}
