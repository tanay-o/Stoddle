// SPDX-License-Identifier: AGPL-3.0-or-later
import { rankLeaderboard } from './ranking';
import type { RankedEntry } from './ranking';
import {
  estimatedWpm,
  expectedPage,
  groupCompletion,
  membersOnSchedule,
  minutesLastWeek,
  minutesThisWeek,
  mostImproved,
  onSchedule,
  pace,
  progress,
  projectedFinish,
  speed,
  streak,
  weeklyMinutes,
} from './stats';
import type { MemberLog } from './stats';
import type { BookMeta, Schedule } from './types';

/** Every per-member metric in the spec's Stats engine table. */
export interface MemberStats {
  currentPage: number;
  progress: number;
  /** Pages per hour; null with no session of 5+ minutes in the last 7 days. */
  speed: number | null;
  wordsPerMinute: number | null;
  minutesThisWeek: number;
  minutesLastWeek: number;
  streak: number;
  /** Pages per day over the last 14 days. */
  pace: number;
  projectedFinish: string | null;
  expectedPage: number;
  onSchedule: boolean;
  weekly: { week: string; minutes: number }[];
}

export function memberStats(
  log: MemberLog,
  book: BookMeta,
  schedule: Schedule,
  now: number,
  timeZone: string,
): MemberStats {
  const pagesPerHour = speed(log.sessions, now);
  const pagesPerDay = pace(log.sessions, now);
  const expected = expectedPage(book, schedule, now, timeZone);
  return {
    currentPage: log.page,
    progress: progress(log.page, book.totalPages),
    speed: pagesPerHour,
    wordsPerMinute: estimatedWpm(pagesPerHour, book.wordsPerPage),
    minutesThisWeek: minutesThisWeek(log.sessions, now, timeZone),
    minutesLastWeek: minutesLastWeek(log.sessions, now, timeZone),
    streak: streak(log.days, now, timeZone),
    pace: pagesPerDay,
    projectedFinish: projectedFinish(
      log.page,
      pagesPerDay,
      book,
      now,
      timeZone,
    ),
    expectedPage: expected,
    onSchedule: onSchedule(log.page, expected, book.totalPages),
    weekly: weeklyMinutes(log.weeks, now, timeZone),
  };
}

export interface CircleMemberStats {
  address: string;
  name: string;
  hidden: boolean;
  stats: MemberStats;
}

export interface CircleSummary {
  /** Mean progress over visible members, 0..1. */
  completion: number;
  onSchedule: number;
  visible: number;
  minutesThisWeek: number;
  mostImproved: string | null;
}

const visibleOnly = (members: CircleMemberStats[]) =>
  members.filter(m => !m.hidden);

/** The circle header: group completion, members on schedule, total minutes this week. Hidden members are left out. */
export function circleSummary(members: CircleMemberStats[]): CircleSummary {
  const visible = visibleOnly(members);
  return {
    completion: groupCompletion(visible.map(m => m.stats.progress)),
    onSchedule: membersOnSchedule(visible.map(m => m.stats.onSchedule)),
    visible: visible.length,
    minutesThisWeek: visible.reduce(
      (sum, m) => sum + m.stats.minutesThisWeek,
      0,
    ),
    mostImproved: mostImproved(
      visible.map(m => ({
        address: m.address,
        minutesThisWeek: m.stats.minutesThisWeek,
        minutesLastWeek: m.stats.minutesLastWeek,
      })),
    ),
  };
}

export type LeaderboardMetric = 'progress' | 'minutes' | 'streak';

const METRIC: Record<LeaderboardMetric, (stats: MemberStats) => number> = {
  progress: stats => stats.progress,
  minutes: stats => stats.minutesThisWeek,
  streak: stats => stats.streak,
};

/** The circle leaderboard for one metric. Hidden members are excluded; ties break by address. */
export function leaderboard(
  members: CircleMemberStats[],
  metric: LeaderboardMetric,
): RankedEntry[] {
  return rankLeaderboard(
    visibleOnly(members).map(m => ({
      address: m.address,
      name: m.name,
      value: METRIC[metric](m.stats),
    })),
  );
}
