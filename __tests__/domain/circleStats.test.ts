// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  leaderboard,
  memberStats,
  circleSummary,
} from '../../src/domain/circleStats';
import type {
  MemberStats,
  CircleMemberStats,
} from '../../src/domain/circleStats';
import { emptyLog, logSession } from '../../src/domain/stats';
import type { BookMeta } from '../../src/domain/types';

const TZ = 'Europe/London';
const NOW = Date.UTC(2026, 10, 12, 18);
const DAY = 86_400_000;
const book: BookMeta = {
  title: 'T',
  author: 'A',
  totalPages: 300,
  wordsPerPage: 275,
  startDate: '2026-11-01',
  targetFinish: '2026-11-30',
};

describe('memberStats', () => {
  test('fills every metric from the log', () => {
    let log = emptyLog();
    log = logSession(
      log,
      {
        id: 'a',
        startPage: 0,
        endPage: 60,
        minutes: 60,
        endedAt: NOW - DAY,
        source: 'manual',
      },
      NOW,
      TZ,
    );
    log = logSession(
      log,
      {
        id: 'b',
        startPage: 60,
        endPage: 120,
        minutes: 60,
        endedAt: NOW,
        source: 'timer',
      },
      NOW,
      TZ,
    );
    const stats = memberStats(log, book, { milestones: [] }, NOW, TZ);
    expect(stats.currentPage).toBe(120);
    expect(stats.progress).toBeCloseTo(0.4);
    expect(stats.speed).toBe(60);
    expect(stats.wordsPerMinute).toBe(275);
    expect(stats.minutesThisWeek).toBe(120);
    expect(stats.streak).toBe(2);
    expect(stats.pace).toBeCloseTo(120 / 14);
    // 180 pages left at 120/14 pages a day is exactly 21 days.
    expect(stats.projectedFinish).toBe('2026-12-03');
    expect(stats.onSchedule).toBe(true);
    expect(stats.weekly).toHaveLength(8);
    expect(stats.weekly[7]).toEqual({ week: '2026-W46', minutes: 120 });
  });
});

const stats = (over: Partial<MemberStats>): MemberStats => ({
  currentPage: 0,
  progress: 0,
  speed: null,
  wordsPerMinute: null,
  minutesThisWeek: 0,
  minutesLastWeek: 0,
  streak: 0,
  pace: 0,
  projectedFinish: null,
  expectedPage: 0,
  onSchedule: false,
  weekly: [],
  ...over,
});

const members: CircleMemberStats[] = [
  {
    address: 'off1c',
    name: 'Cy',
    hidden: false,
    stats: stats({
      progress: 0.5,
      minutesThisWeek: 90,
      streak: 3,
      onSchedule: true,
    }),
  },
  {
    address: 'off1a',
    name: 'Ada',
    hidden: false,
    stats: stats({
      progress: 0.5,
      minutesThisWeek: 30,
      minutesLastWeek: 0,
      streak: 5,
    }),
  },
  {
    address: 'off1b',
    name: 'Bo',
    hidden: true,
    stats: stats({
      progress: 0.9,
      minutesThisWeek: 500,
      streak: 9,
      onSchedule: true,
    }),
  },
  {
    address: 'off1d',
    name: 'Di',
    hidden: false,
    stats: stats({ progress: 0.2, minutesThisWeek: 60, minutesLastWeek: 50 }),
  },
];

describe('leaderboard', () => {
  test('progress: hidden members excluded, ties share a rank and break by address', () => {
    expect(
      leaderboard(members, 'progress').map(e => [e.rank, e.address]),
    ).toEqual([
      [1, 'off1a'],
      [1, 'off1c'],
      [3, 'off1d'],
    ]);
  });

  test('minutes this week and streak', () => {
    expect(leaderboard(members, 'minutes').map(e => e.address)).toEqual([
      'off1c',
      'off1d',
      'off1a',
    ]);
    expect(leaderboard(members, 'streak').map(e => e.value)).toEqual([5, 3, 0]);
  });

  test('two phones holding the same docs in any order render the same board', () => {
    const shuffled = [members[3], members[1], members[2], members[0]];
    expect(leaderboard(shuffled, 'progress')).toEqual(
      leaderboard(members, 'progress'),
    );
  });
});

describe('circleSummary', () => {
  test('counts visible members only', () => {
    const summary = circleSummary(members);
    expect(summary.completion).toBeCloseTo(0.4);
    expect(summary).toMatchObject({
      onSchedule: 1,
      visible: 3,
      minutesThisWeek: 180,
      mostImproved: 'off1c',
    });
  });
});
