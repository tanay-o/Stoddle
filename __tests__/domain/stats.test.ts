// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  currentPage,
  deleteSession,
  editSession,
  emptyLog,
  estimatedWpm,
  eventsAttended,
  expectedPage,
  groupCompletion,
  logSession,
  membersOnSchedule,
  minutesLastWeek,
  minutesThisWeek,
  mostImproved,
  onSchedule,
  pace,
  progress,
  projectedFinish,
  sessionPages,
  speed,
  minutesLeft,
  streak,
  weeklyMinutes,
} from '../../src/domain/stats';
import type { BookMeta, Session } from '../../src/domain/types';

const TZ = 'UTC';
const day = (d: number, h = 12, min = 0) => Date.UTC(2026, 10, d, h, min);
const NOW = day(11); // Wednesday of 2026-W46

let nextId = 0;
const session = (
  startPage: number,
  endPage: number,
  minutes: number,
  endedAt: number,
): Session => ({
  id: `s${nextId++}`,
  startPage,
  endPage,
  minutes,
  endedAt,
  source: 'manual',
});

const book: BookMeta = {
  title: 'T',
  author: 'A',
  totalPages: 300,
  wordsPerPage: 275,
  startDate: '2026-11-01',
  targetFinish: '2026-12-01',
};

describe('per-session and speed', () => {
  it('computes pages in a session', () => {
    expect(sessionPages(session(10, 35, 5, NOW))).toBe(25);
  });

  it('takes the median over the last 7 days', () => {
    const sessions = [
      session(0, 30, 60, day(10)),
      session(30, 50, 30, day(9)),
      session(50, 100, 60, day(8)),
    ];
    expect(speed(sessions, NOW)).toBe(40);
  });

  it('averages the middle two for an even count', () => {
    expect(
      speed([session(0, 30, 60, day(10)), session(30, 50, 30, day(9))], NOW),
    ).toBe(35);
  });

  it('ignores sessions under 5 minutes', () => {
    expect(
      speed([session(0, 100, 4, day(10)), session(0, 30, 60, day(10))], NOW),
    ).toBe(30);
  });

  it('includes a session of exactly 5 minutes', () => {
    expect(speed([session(0, 5, 5, day(10))], NOW)).toBe(60);
  });

  it('ignores sessions older than 7 days', () => {
    expect(speed([session(0, 30, 60, day(4, 11, 59))], NOW)).toBeNull();
  });

  it('is null with no sessions', () => {
    expect(speed([], NOW)).toBeNull();
  });

  it('estimates words per minute, rounded', () => {
    expect(estimatedWpm(40, 275)).toBe(183);
    expect(estimatedWpm(null, 275)).toBeNull();
  });
});

describe('current page and progress', () => {
  it('uses the highest end page of retained sessions', () => {
    expect(
      currentPage([session(0, 50, 10, NOW), session(10, 20, 10, NOW)], 0),
    ).toBe(50);
  });

  it('never drops below the page floor', () => {
    expect(currentPage([session(0, 50, 10, NOW)], 120)).toBe(120);
  });

  it('is the page floor with no sessions', () => {
    expect(currentPage([], 7)).toBe(7);
  });

  it('computes and clamps progress', () => {
    expect(progress(150, 300)).toBe(0.5);
    expect(progress(400, 300)).toBe(1);
    expect(progress(-1, 300)).toBe(0);
  });
});

describe('weekly minutes', () => {
  it('counts Monday 00:00 in this week and Sunday 23:59 in the last', () => {
    const sessions = [
      session(0, 1, 10, day(9, 0, 0)),
      session(1, 2, 7, day(8, 23, 59)),
    ];
    expect(minutesThisWeek(sessions, NOW, TZ)).toBe(10);
    expect(minutesLastWeek(sessions, NOW, TZ)).toBe(7);
  });

  it('returns the last 8 ISO weeks oldest first, with zeros for gaps', () => {
    const bars = weeklyMinutes(
      {
        '2026-W46': { minutes: 30, pages: 1, sessions: 1 },
        '2026-W40': { minutes: 5, pages: 1, sessions: 1 },
      },
      NOW,
      TZ,
    );
    expect(bars.map(b => b.week)).toEqual([
      '2026-W39',
      '2026-W40',
      '2026-W41',
      '2026-W42',
      '2026-W43',
      '2026-W44',
      '2026-W45',
      '2026-W46',
    ]);
    expect(bars.map(b => b.minutes)).toEqual([0, 5, 0, 0, 0, 0, 0, 30]);
  });
});

describe('streak', () => {
  const run = (end: number, length: number): Record<string, number> => {
    const days: Record<string, number> = {};
    for (let i = 0; i < length; i++) {
      days[new Date(day(end) - i * 86_400_000).toISOString().slice(0, 10)] = 10;
    }
    return days;
  };

  it('counts back from today', () => {
    expect(streak(run(11, 3), NOW, TZ)).toBe(3);
  });

  it('counts back from yesterday if today has none yet', () => {
    expect(streak(run(10, 2), NOW, TZ)).toBe(2);
  });

  it('is 0 when neither today nor yesterday has a session', () => {
    expect(streak(run(9, 5), NOW, TZ)).toBe(0);
  });

  it('stops at a gap', () => {
    expect(streak({ ...run(11, 2), '2026-11-08': 10 }, NOW, TZ)).toBe(2);
  });

  it('treats a day of 0 minutes as no session', () => {
    expect(streak({ ...run(10, 1), '2026-11-11': 0 }, NOW, TZ)).toBe(1);
  });

  it('uses the local date across midnight', () => {
    const justAfterMidnightInKolkata = Date.UTC(2026, 10, 10, 19);
    expect(
      streak(
        { '2026-11-11': 10, '2026-11-10': 10 },
        justAfterMidnightInKolkata,
        'Asia/Kolkata',
      ),
    ).toBe(2);
    expect(
      streak(
        { '2026-11-11': 10, '2026-11-10': 10 },
        justAfterMidnightInKolkata,
        'UTC',
      ),
    ).toBe(1);
  });

  it('runs past 8 weeks', () => {
    expect(streak(run(11, 70), NOW, TZ)).toBe(70);
  });
});

describe('pace and projection', () => {
  it('averages pages over the last 14 days', () => {
    const sessions = [
      session(0, 20, 10, day(10)),
      session(20, 28, 10, day(1)),
      session(0, 100, 10, day(-10)),
    ];
    expect(pace(sessions, NOW)).toBe(2);
  });

  it('projects a finish date', () => {
    expect(projectedFinish(100, 3, book, NOW, TZ)).toBe('2027-01-17');
  });

  it('is null at zero pace', () => {
    expect(projectedFinish(100, 0, book, NOW, TZ)).toBeNull();
  });
});

describe('schedule', () => {
  it('interpolates between start and target with no milestones', () => {
    expect(expectedPage(book, { milestones: [] }, NOW, TZ)).toBe(100);
  });

  it('interpolates from the start to the first milestone', () => {
    expect(
      expectedPage(
        book,
        { milestones: [{ date: '2026-11-21', page: 250 }] },
        NOW,
        TZ,
      ),
    ).toBe(125);
  });

  it('interpolates between milestones given in any order', () => {
    const milestones = [
      { date: '2026-11-16', page: 250 },
      { date: '2026-11-06', page: 50 },
    ];
    expect(expectedPage(book, { milestones }, NOW, TZ)).toBe(150);
  });

  it('holds at the last milestone afterward', () => {
    expect(
      expectedPage(
        book,
        { milestones: [{ date: '2026-11-06', page: 50 }] },
        NOW,
        TZ,
      ),
    ).toBe(50);
  });

  it('is 0 before the start and total pages after the target', () => {
    expect(
      expectedPage(book, { milestones: [] }, Date.UTC(2026, 9, 1), TZ),
    ).toBe(0);
    expect(
      expectedPage(book, { milestones: [] }, Date.UTC(2027, 0, 1), TZ),
    ).toBe(300);
  });

  it('allows being 5 percent of the book behind', () => {
    expect(onSchedule(85, 100, 300)).toBe(true);
    expect(onSchedule(84, 100, 300)).toBe(false);
  });
});

describe('group stats', () => {
  it('averages completion', () => {
    expect(groupCompletion([0.5, 1])).toBe(0.75);
    expect(groupCompletion([])).toBe(0);
  });

  it('counts members on schedule', () => {
    expect(membersOnSchedule([true, false, true])).toBe(2);
  });

  it('picks the largest week-over-week gain', () => {
    expect(
      mostImproved([
        { address: 'a', minutesThisWeek: 50, minutesLastWeek: 40 },
        { address: 'b', minutesThisWeek: 30, minutesLastWeek: 0 },
      ]),
    ).toBe('b');
  });

  it('breaks most-improved ties by address', () => {
    expect(
      mostImproved([
        { address: 'b', minutesThisWeek: 10, minutesLastWeek: 0 },
        { address: 'a', minutesThisWeek: 10, minutesLastWeek: 0 },
      ]),
    ).toBe('a');
  });

  it('has no most improved with no members', () => {
    expect(mostImproved([])).toBeNull();
  });

  it('counts check-ins across occurrences for one member', () => {
    const keys = [
      'e1.0.off1a.in',
      'e1.1.off1a.in',
      'e1.0.off1a',
      'e1.0.off1b.in',
    ];
    expect(eventsAttended(keys, 'off1a')).toBe(2);
  });
});

describe('write rules', () => {
  it('logging updates rollups and page', () => {
    const log = logSession(emptyLog(), session(0, 40, 30, NOW), NOW, TZ);
    expect(log.page).toBe(40);
    expect(log.weeks['2026-W46']).toEqual({
      minutes: 30,
      pages: 40,
      sessions: 1,
    });
    expect(log.days['2026-11-11']).toBe(30);
  });

  it('adds to existing rollups in the same week and day', () => {
    let log = logSession(emptyLog(), session(0, 40, 30, NOW), NOW, TZ);
    log = logSession(log, session(40, 50, 15, NOW + 1), NOW + 1, TZ);
    expect(log.weeks['2026-W46']).toEqual({
      minutes: 45,
      pages: 50,
      sessions: 2,
    });
    expect(log.days['2026-11-11']).toBe(45);
  });

  it('re-reading earlier pages does not lower the page', () => {
    let log = logSession(emptyLog(), session(0, 40, 30, NOW), NOW, TZ);
    log = logSession(log, session(5, 10, 15, NOW + 1), NOW + 1, TZ);
    expect(log.page).toBe(40);
  });

  it('deleting a mistyped session lowers the page', () => {
    const typo = session(40, 250, 30, NOW);
    let log = logSession(emptyLog(), session(0, 40, 30, NOW - 1), NOW - 1, TZ);
    log = logSession(log, typo, NOW, TZ);
    log = deleteSession(log, typo.id, TZ);
    expect(log.page).toBe(40);
  });

  it('deleting recomputes the rollup and day, keeping the keys at zero', () => {
    const only = session(0, 40, 30, NOW);
    const log = deleteSession(
      logSession(emptyLog(), only, NOW, TZ),
      only.id,
      TZ,
    );
    expect(log.sessions).toEqual([]);
    expect(log.weeks['2026-W46']).toEqual({
      minutes: 0,
      pages: 0,
      sessions: 0,
    });
    expect(log.days['2026-11-11']).toBe(0);
  });

  it('editing recomputes the rollup, day and page', () => {
    const original = session(0, 40, 30, NOW);
    const log = editSession(
      logSession(emptyLog(), original, NOW, TZ),
      { ...original, endPage: 25, minutes: 20 },
      TZ,
    );
    expect(log.page).toBe(25);
    expect(log.weeks['2026-W46']).toEqual({
      minutes: 20,
      pages: 25,
      sessions: 1,
    });
    expect(log.days['2026-11-11']).toBe(20);
  });

  it('editing a session onto another day recomputes both days and weeks', () => {
    const original = session(0, 40, 30, day(16));
    const log = editSession(
      logSession(emptyLog(), original, day(16), TZ),
      { ...original, endedAt: day(15) },
      TZ,
    );
    expect(log.days['2026-11-16']).toBe(0);
    expect(log.days['2026-11-15']).toBe(30);
    expect(log.weeks['2026-W47']).toEqual({
      minutes: 0,
      pages: 0,
      sessions: 0,
    });
    expect(log.weeks['2026-W46']).toEqual({
      minutes: 30,
      pages: 40,
      sessions: 1,
    });
  });

  it('pruning raises the page floor and keeps the page', () => {
    const old = session(0, 200, 60, Date.UTC(2026, 8, 13, 12));
    let log = logSession(emptyLog(), old, old.endedAt, TZ);
    log = logSession(log, session(10, 20, 10, NOW), NOW, TZ);
    expect(log.sessions.some(s => s.id === old.id)).toBe(false);
    expect(log.pageFloor).toBe(200);
    expect(log.page).toBe(200);
  });

  it('keeps every session in the oldest retained ISO week', () => {
    const edge = session(0, 10, 60, Date.UTC(2026, 8, 14, 0));
    let log = logSession(emptyLog(), edge, edge.endedAt, TZ);
    log = logSession(log, session(10, 20, 10, NOW), NOW, TZ);
    expect(log.sessions.some(s => s.id === edge.id)).toBe(true);
    expect(log.pageFloor).toBe(0);
  });

  it('keeps the page at the floor after deleting all retained sessions', () => {
    const recent = session(10, 20, 10, NOW);
    const log = deleteSession(
      logSession({ ...emptyLog(), pageFloor: 200 }, recent, NOW, TZ),
      recent.id,
      TZ,
    );
    expect(log.page).toBe(200);
  });

  it('drops day entries older than 2 years only', () => {
    const start = { ...emptyLog(), days: { '2024-11-10': 5, '2024-11-11': 5 } };
    const log = logSession(start, session(0, 1, 1, NOW), NOW, TZ);
    expect(log.days['2024-11-10']).toBe(undefined);
    expect(log.days['2024-11-11']).toBe(5);
  });

  it('keeps old week rollups through pruning', () => {
    const old = session(0, 200, 60, Date.UTC(2026, 8, 13, 12));
    let log = logSession(emptyLog(), old, old.endedAt, TZ);
    log = logSession(log, session(200, 210, 10, NOW), NOW, TZ);
    expect(log.weeks['2026-W37']).toEqual({
      minutes: 60,
      pages: 200,
      sessions: 1,
    });
  });

  it('does not mutate the input log', () => {
    const before = emptyLog();
    logSession(before, session(0, 1, 1, NOW), NOW, TZ);
    expect(before).toEqual(emptyLog());
  });
});

describe('minutes left', () => {
  it('works out the time left at the reading speed', () => {
    expect(minutesLeft(100, 352, 42)).toBe(360);
    expect(minutesLeft(352, 352, 42)).toBe(0);
    expect(minutesLeft(10, 20, 7)).toBe(86);
  });
  it('is none without a speed', () => {
    expect(minutesLeft(1, 10, null)).toBeNull();
    expect(minutesLeft(1, 10, 0)).toBeNull();
  });
});
