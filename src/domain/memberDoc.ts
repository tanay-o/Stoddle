// SPDX-License-Identifier: AGPL-3.0-or-later
import { MAIN_BOOK, bookCollections } from './circleBooks';
import { NOW_COLLECTION, toJsonValue } from './docs';
import { currentPage } from './stats';
import type { MemberLog } from './stats';
import type { DataValue, Session, WeekRollup } from './types';
import { asJson, asNumber, collection, isObject } from './docJson';

function isSession(value: unknown): value is Session {
  if (!isObject(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.startPage === 'number' &&
    typeof value.endPage === 'number' &&
    typeof value.minutes === 'number' &&
    typeof value.endedAt === 'number' &&
    (value.source === 'manual' || value.source === 'timer')
  );
}

function isRollup(value: unknown): value is WeekRollup {
  return (
    isObject(value) &&
    typeof value.minutes === 'number' &&
    typeof value.pages === 'number' &&
    typeof value.sessions === 'number'
  );
}

/**
 * One member's log of one of the circle's books, from their `p.<address>` doc's `docJson`.
 * Anything unreadable is skipped.
 */
export function memberLogFromDoc(
  doc: unknown,
  bookId: string = MAIN_BOOK,
): MemberLog {
  const names = bookCollections(bookId);
  const now = collection(doc, names.now);
  const rawSessions = collection(doc, names.sessions);
  const rawWeeks = collection(doc, names.weeks);
  const rawDays = collection(doc, names.days);

  const sessions = Array.isArray(rawSessions)
    ? rawSessions.map(asJson).filter(isSession)
    : [];
  const weeks: Record<string, WeekRollup> = {};
  if (isObject(rawWeeks)) {
    for (const [key, value] of Object.entries(rawWeeks)) {
      const rollup = asJson(value);
      if (isRollup(rollup)) weeks[key] = rollup;
    }
  }
  const days: Record<string, number> = {};
  if (isObject(rawDays)) {
    for (const [key, value] of Object.entries(rawDays)) {
      const minutes = asNumber(value);
      if (minutes !== null) days[key] = minutes;
    }
  }
  const pageFloor = (isObject(now) ? asNumber(now.pageFloor) : null) ?? 0;
  const page =
    (isObject(now) ? asNumber(now.page) : null) ??
    currentPage(sessions, pageFloor);
  return { sessions, weeks, days, pageFloor, page };
}

export type LogWrite =
  | { op: 'set'; coll: string; key: string; value: DataValue }
  | { op: 'delete'; coll: string; key: string }
  | { op: 'push'; coll: string; items: DataValue[] }
  | {
      op: 'replaceList';
      coll: string;
      previousLength: number;
      items: DataValue[];
    };

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function mapWrites<T>(
  coll: string,
  before: Record<string, T>,
  after: Record<string, T>,
  encode: (value: T) => DataValue,
): LogWrite[] {
  const writes: LogWrite[] = [];
  for (const [key, value] of Object.entries(after)) {
    if (!(key in before) || !same(before[key], value))
      writes.push({ op: 'set', coll, key, value: encode(value) });
  }
  for (const key of Object.keys(before)) {
    if (!(key in after)) writes.push({ op: 'delete', coll, key });
  }
  return writes;
}

/**
 * The writes that turn one member log into the next, following the spec's write rules.
 * A plain append only pushes; an edit, a delete or pruning rewrites the list.
 */
export function planLogWrites(
  before: MemberLog,
  after: MemberLog,
  now: number,
  bookId: string = MAIN_BOOK,
): LogWrite[] {
  const names = bookCollections(bookId);
  const writes: LogWrite[] = [];
  const appended =
    after.sessions.length >= before.sessions.length &&
    before.sessions.every((s, i) => same(s, after.sessions[i]));
  if (appended) {
    const added = after.sessions.slice(before.sessions.length);
    if (added.length > 0)
      writes.push({
        op: 'push',
        coll: names.sessions,
        items: added.map(toJsonValue),
      });
  } else {
    writes.push({
      op: 'replaceList',
      coll: names.sessions,
      previousLength: before.sessions.length,
      items: after.sessions.map(toJsonValue),
    });
  }
  writes.push(
    ...mapWrites(names.weeks, before.weeks, after.weeks, toJsonValue),
  );
  writes.push(
    ...mapWrites(names.days, before.days, after.days, value => ({
      kind: 'int',
      value,
    })),
  );
  if (after.pageFloor !== before.pageFloor) {
    writes.push({
      op: 'set',
      coll: names.now,
      key: 'pageFloor',
      value: { kind: 'int', value: after.pageFloor },
    });
  }
  writes.push({
    op: 'set',
    coll: names.now,
    key: 'page',
    value: { kind: 'int', value: after.page },
  });
  // When this member last wrote anything stays in the shared `now`, which Members reads.
  writes.push({
    op: 'set',
    coll: NOW_COLLECTION,
    key: 'updatedAt',
    value: { kind: 'int', value: now },
  });
  return writes;
}
