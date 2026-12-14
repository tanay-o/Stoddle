// SPDX-License-Identifier: AGPL-3.0-or-later
/** The reader's notification choices, kept in `kv`. */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import {
  DEFAULT_NOTIFICATIONS,
  parseNotificationPrefs,
} from '../domain/notificationPrefs';
import type {
  NotificationPrefs,
  NotificationSwitch,
} from '../domain/notificationPrefs';
import { services } from './services';

export const KV_NOTIFICATION_PREFS = 'notification_prefs';

interface NotificationPrefsState {
  choices: NotificationPrefs;
  load(): Promise<void>;
  set(key: NotificationSwitch, on: boolean): Promise<void>;
  setReminderTime(minutes: number): Promise<void>;
  restoreDefaults(): Promise<void>;
  /** Back to the defaults, without saving: Reset this phone has just wiped storage. */
  forget(): void;
}

const save = async (choices: NotificationPrefs) =>
  kvSet(await services().db, KV_NOTIFICATION_PREFS, JSON.stringify(choices));

export const useNotificationPrefs = create<NotificationPrefsState>()(
  (set, get) => ({
    choices: DEFAULT_NOTIFICATIONS,

    async load() {
      const raw = await kvGet(await services().db, KV_NOTIFICATION_PREFS);
      set({ choices: parseNotificationPrefs(raw) });
    },

    async set(key, on) {
      const choices = { ...get().choices, [key]: on };
      set({ choices });
      await save(choices);
    },

    async setReminderTime(minutes) {
      const choices = { ...get().choices, reminderMinutes: minutes };
      set({ choices });
      await save(choices);
    },

    async restoreDefaults() {
      set({ choices: DEFAULT_NOTIFICATIONS });
      await save(DEFAULT_NOTIFICATIONS);
    },

    forget() {
      set({ choices: DEFAULT_NOTIFICATIONS });
    },
  }),
);
