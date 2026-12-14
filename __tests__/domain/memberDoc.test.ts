// SPDX-License-Identifier: AGPL-3.0-or-later
import { memberLogFromDoc, planLogWrites } from '../../src/domain/memberDoc';
import { deleteSession, emptyLog, logSession } from '../../src/domain/stats';
import type { MemberLog } from '../../src/domain/stats';
import type { Session } from '../../src/domain/types';

const TZ = 'Europe/London';
const NOW = Date.UTC(2026, 10, 12, 18);

const session = (
  id: string,
  startPage: number,
  endPage: number,
  minutes = 30,
  endedAt = NOW,
): Session => ({
  id,
  startPage,
  endPage,
  minutes,
  endedAt,
  source: 'manual',
});

const expected: MemberLog = {
  sessions: [session('a', 0, 20), session('b', 20, 45)],
  weeks: { '2026-W46': { minutes: 60, pages: 45, sessions: 2 } },
  days: { '2026-11-12': 60 },
  pageFloor: 0,
  page: 45,
};

describe('memberLogFromDoc', () => {
  test('reads values typed as written ({ kind, value })', () => {
    const doc = {
      now: {
        page: { kind: 'int', value: 45 },
        pageFloor: { kind: 'int', value: 0 },
      },
      sessions: expected.sessions.map(s => ({
        kind: 'text',
        value: JSON.stringify(s),
      })),
      weeks: {
        '2026-W46': {
          kind: 'text',
          value: JSON.stringify(expected.weeks['2026-W46']),
        },
      },
      days: { '2026-11-12': { kind: 'int', value: 60 } },
    };
    expect(memberLogFromDoc(doc)).toEqual(expected);
  });

  test('reads plain values', () => {
    const doc = {
      now: { page: 45, pageFloor: 0 },
      sessions: expected.sessions.map(s => JSON.stringify(s)),
      weeks: { '2026-W46': JSON.stringify(expected.weeks['2026-W46']) },
      days: { '2026-11-12': 60 },
    };
    expect(memberLogFromDoc(doc)).toEqual(expected);
  });

  test('reads collections nested under "collections"', () => {
    const doc = {
      collections: {
        now: { page: 45 },
        sessions: expected.sessions.map(s => JSON.stringify(s)),
      },
    };
    expect(memberLogFromDoc(doc)).toMatchObject({
      page: 45,
      sessions: expected.sessions,
    });
  });

  test('skips anything unreadable and works out the page when now.page is missing', () => {
    const doc = {
      sessions: [
        'not json',
        JSON.stringify({ id: 'x' }),
        JSON.stringify(session('c', 10, 30)),
      ],
      days: { d: 'x' },
    };
    expect(memberLogFromDoc(doc)).toEqual({
      sessions: [session('c', 10, 30)],
      weeks: {},
      days: {},
      pageFloor: 0,
      page: 30,
    });
  });

  test('an empty or missing doc is an empty log', () => {
    expect(memberLogFromDoc(null)).toEqual(emptyLog());
    expect(memberLogFromDoc({})).toEqual(emptyLog());
  });
});

describe('planLogWrites', () => {
  test('a new session only pushes, then updates the rollups and now', () => {
    const before = logSession(emptyLog(), session('a', 0, 20), NOW, TZ);
    const after = logSession(before, session('b', 20, 45), NOW, TZ);
    const writes = planLogWrites(before, after, NOW);
    expect(writes[0]).toEqual({
      op: 'push',
      coll: 'sessions',
      items: [{ kind: 'text', value: JSON.stringify(session('b', 20, 45)) }],
    });
    expect(writes).toContainEqual({
      op: 'set',
      coll: 'weeks',
      key: '2026-W46',
      value: {
        kind: 'text',
        value: JSON.stringify({ minutes: 60, pages: 45, sessions: 2 }),
      },
    });
    expect(writes).toContainEqual({
      op: 'set',
      coll: 'days',
      key: '2026-11-12',
      value: { kind: 'int', value: 60 },
    });
    expect(writes).toContainEqual({
      op: 'set',
      coll: 'now',
      key: 'page',
      value: { kind: 'int', value: 45 },
    });
    expect(writes).toContainEqual({
      op: 'set',
      coll: 'now',
      key: 'updatedAt',
      value: { kind: 'int', value: NOW },
    });
    expect(writes.some(w => w.op === 'replaceList' || w.op === 'delete')).toBe(
      false,
    );
  });

  test('a delete rewrites the list and recomputes the day', () => {
    const before = logSession(
      logSession(emptyLog(), session('a', 0, 20), NOW, TZ),
      session('b', 20, 45),
      NOW,
      TZ,
    );
    const after = deleteSession(before, 'b', TZ);
    const writes = planLogWrites(before, after, NOW);
    expect(writes[0]).toEqual({
      op: 'replaceList',
      coll: 'sessions',
      previousLength: 2,
      items: [{ kind: 'text', value: JSON.stringify(session('a', 0, 20)) }],
    });
    expect(writes).toContainEqual({
      op: 'set',
      coll: 'days',
      key: '2026-11-12',
      value: { kind: 'int', value: 30 },
    });
    expect(writes).toContainEqual({
      op: 'set',
      coll: 'now',
      key: 'page',
      value: { kind: 'int', value: 20 },
    });
  });

  test('days pruned after two years are deleted', () => {
    const before: MemberLog = { ...emptyLog(), days: { '2024-01-01': 30 } };
    const after = logSession(before, session('a', 0, 10), NOW, TZ);
    expect(planLogWrites(before, after, NOW)).toContainEqual({
      op: 'delete',
      coll: 'days',
      key: '2024-01-01',
    });
  });
});
