// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How a conversation is laid out, as in Messages (0.10.0): runs of one sender sit close together
 * with the tail on the last bubble of each run; a time line opens the thread and follows every gap
 * of more than 15 minutes (which also ends a run); your delivery status shows under your newest
 * message only. And the time an inbox row shows. `now` and `timeZone` are parameters.
 */
import { daysBetween, localDate, localMinutes } from './week';

export const THREAD_GAP_MS = 15 * 60_000;

export interface ThreadSlot {
  id: string;
  /** Starts a run: the sender's name shows above it in a group chat. */
  first: boolean;
  /** Ends a run: the bubble has its tail. */
  tail: boolean;
  /** A time line shows above it. */
  timeBreak: boolean;
  /** Your newest message: its status shows under it. */
  status: boolean;
}

/** Oldest first, as stored. */
export function threadLayout(
  messages: { id: string; sender: string; ts: number }[],
  me: string,
): ThreadSlot[] {
  const newestMine = [...messages].reverse().find(m => m.sender === me)?.id;
  return messages.map((m, i) => {
    const before = messages[i - 1];
    const after = messages[i + 1];
    const timeBreak = !before || m.ts - before.ts > THREAD_GAP_MS;
    const breaksAfter = !after || after.ts - m.ts > THREAD_GAP_MS;
    return {
      id: m.id,
      first: timeBreak || before!.sender !== m.sender,
      tail: breaksAfter || after!.sender !== m.sender,
      timeBreak,
      status: m.id === newestMine,
    };
  });
}

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const clock = (at: number, timeZone: string) => {
  const minutes = localMinutes(at, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
};

/** An inbox row's time: "09:05" today, "Yesterday", the weekday this week, else "12 Nov". */
export function inboxTime(at: number | null, now: number, timeZone: string): string {
  if (at === null) return '';
  const day = localDate(at, timeZone);
  const ago = daysBetween(day, localDate(now, timeZone));
  if (ago <= 0) return clock(at, timeZone);
  if (ago === 1) return 'Yesterday';
  if (ago < 7) return DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]!;
  return `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
}

/** A thread's time line: "Today 09:05", "Yesterday 18:30", "Sunday 18:30" or "12 Nov 18:30". */
export function threadTime(at: number, now: number, timeZone: string): string {
  const day = inboxTime(at, now, timeZone);
  return `${day.includes(':') ? 'Today' : day} ${clock(at, timeZone)}`;
}
