// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The notifications that are scheduled ahead, so they come with the app closed: an hour before each
 * meetup, and the daily reading reminder. Pure: `now` and the time zone are parameters.
 */
import { rsvpKey } from './docs';
import type { Responses } from './eventDocs';
import { listOccurrences } from './events';
import type { NotificationPrefs } from './notificationPrefs';
import { meetupKnownKey } from './notices';
import type { Post } from './notify';
import type { CircleEvent } from './types';
import { loanReminderTime } from './loans';
import type { Loan } from './loans';
import { addDays, localDate, localTime } from './week';

export interface Scheduled extends Post {
  /** When it is shown. */
  at: number;
}

export const MEETUP_LEAD_MS = 3_600_000;
// iOS keeps only the 64 soonest scheduled notifications.
const MAX_MEETUPS = 32;
/** One-shot rather than repeating, so a day already logged can be left out. */
const READING_DAYS = 14;

export function meetupReminders(input: {
  circles: {
    circleId: string;
    circleName: string;
    events: CircleEvent[];
    responses: Responses;
  }[];
  me: string;
  now: number;
  timeZone: string;
  prefs: NotificationPrefs;
}): Scheduled[] {
  const { me, now, timeZone, prefs } = input;
  if (!prefs.meetups) return [];
  const out: Scheduled[] = [];
  for (const { circleId, circleName, events, responses } of input.circles) {
    for (const event of events) {
      if (event.cancelled) continue;
      for (const { n, startsAt } of listOccurrences(event, timeZone)) {
        const at = startsAt - MEETUP_LEAD_MS;
        if (at <= now || responses[rsvpKey(event.id, n, me)] === 'no') continue;
        out.push({
          id: `meetup:${circleId}:${event.id}:${n}`,
          channel: 'meetups',
          title: event.title,
          body: ['In 1 hour', event.place, circleName]
            .filter(Boolean)
            .join(' · '),
          threadId: 'meetups',
          target: {
            type: 'meetup',
            circleId,
            eventId: event.id,
            known: meetupKnownKey(circleId, event.id),
          },
          at,
        });
      }
    }
  }
  return out
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    .slice(0, MAX_MEETUPS);
}

export function readingReminders(input: {
  now: number;
  timeZone: string;
  prefs: NotificationPrefs;
  loggedToday: boolean;
}): Scheduled[] {
  const { now, timeZone, prefs, loggedToday } = input;
  if (!prefs.readingReminder) return [];
  const today = localDate(now, timeZone);
  return Array.from({ length: READING_DAYS }, (_, i) => addDays(today, i))
    .map(
      (date): Scheduled => ({
        id: `reading:${date}`,
        channel: 'reminder',
        title: 'A quiet moment to read',
        body: 'Pick up where you left off.',
        threadId: 'reading',
        target: { type: 'log' },
        at: localTime(date, prefs.reminderMinutes, timeZone),
      }),
    )
    .filter(r => r.at > now && !(loggedToday && r.id === `reading:${today}`));
}

const LOAN_REMINDER_MINUTES = 10 * 60;

/**
 * Lending (2026-12-02): one gentle reminder before Return by, at 10:00 local: a few days before
 * for the lender, a week before for the borrower. None after the date, and never "overdue".
 */
export function loanReminders(input: {
  loans: Loan[];
  now: number;
  timeZone: string;
}): Scheduled[] {
  const { loans, now, timeZone } = input;
  const out: Scheduled[] = [];
  for (const loan of loans) {
    const day = loanReminderTime(loan, now);
    if (day === null) continue;
    const at = localTime(
      localDate(day, timeZone),
      LOAN_REMINDER_MINUTES,
      timeZone,
    );
    if (at <= now) continue;
    const name = loan.peer.name || 'Your friend';
    out.push({
      id: `loan:${loan.id}`,
      channel: 'reminder',
      title: `${loan.edition.title} is due back soon`,
      body:
        loan.role === 'lender'
          ? `${name} has it for a few more days.`
          : `${name} lent it to you. It goes back in a week.`,
      threadId: 'loans',
      target: { type: 'log' },
      at,
    });
  }
  return out;
}
