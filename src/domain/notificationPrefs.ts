// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which notifications the reader wants, saved on this phone. See `domain/notify.ts` for what is
 * posted and `domain/reminders.ts` for what is scheduled.
 */
export interface NotificationPrefs {
  messages: boolean;
  circleChats: boolean;
  meetups: boolean;
  /** Friend requests, circle invites and people asking to join. */
  requests: boolean;
  readingReminder: boolean;
  /** Show a message's text; off says only that there is one. */
  previews: boolean;
  /** Keep the mesh running when the app leaves the screen, so messages can arrive. */
  listenInBackground: boolean;
  /** When the reading reminder comes, in minutes after local midnight. */
  reminderMinutes: number;
}

/** The choices that are a switch. */
export type NotificationSwitch = {
  [K in keyof NotificationPrefs]: NotificationPrefs[K] extends boolean
    ? K
    : never;
}[keyof NotificationPrefs];

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  messages: true,
  circleChats: true,
  meetups: true,
  requests: true,
  readingReminder: false,
  previews: true,
  listenInBackground: true,
  reminderMinutes: 20 * 60,
};

const isMinuteOfDay = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < 24 * 60;

export function parseNotificationPrefs(raw: string | null): NotificationPrefs {
  const prefs = { ...DEFAULT_NOTIFICATIONS };
  if (!raw) return prefs;
  try {
    const saved = JSON.parse(raw) as Record<string, unknown> | null;
    for (const key of Object.keys(prefs) as (keyof NotificationPrefs)[]) {
      const value = saved?.[key];
      if (key === 'reminderMinutes') {
        if (isMinuteOfDay(value)) prefs[key] = value;
      } else if (typeof value === 'boolean') prefs[key] = value;
    }
  } catch {
    // Unreadable: the defaults.
  }
  return prefs;
}
