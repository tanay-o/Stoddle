// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Asking to send notifications: when a profile is ready (the end of onboarding, or the first
 * launch since 2026-12-05 for a reader never asked, so someone who only receives gets alerts too),
 * after you first send a message, answer a meetup or ask to be friends, and when you turn a switch
 * on. The phone shows its prompt once. Its own file so the stores that ask don't import the one
 * that posts, which imports them.
 */
import { create } from 'zustand';

import type { NotifyPermission } from '../notify/Notifier';
import { useIdentity } from './identity';
import { services } from './services';

const warn = (error: unknown) => console.warn('[notify]', error);

/** What the phone says now, for Settings → Notifications. Looking never asks. */
export const useNotifyPermission = create<{
  state: NotifyPermission | null;
  refresh(): Promise<void>;
  /** For a switch being turned on: shows the prompt if the phone still can. */
  allow(): Promise<void>;
}>()(set => ({
  state: null,
  async refresh() {
    const notifier = services().notifier;
    if (notifier) set({ state: await notifier.permission() });
  },
  async allow() {
    const notifier = services().notifier;
    if (!notifier) return;
    const now = await notifier.permission();
    set({ state: now === 'allowed' ? now : await notifier.request() });
  },
}));

/** Shows the phone's prompt if it has never been shown. Never blocks or fails what called it. */
export function askToNotify(): Promise<void> {
  const notifier = services().notifier;
  if (!notifier) return Promise.resolve();
  return notifier
    .permission()
    .then(async state => {
      if (state === 'notAsked') await notifier.request();
    })
    .catch(warn);
}

/** Call once at start: asks when the phone has a profile, if it has never been asked. */
export function attachNotifyAsk(): () => void {
  if (useIdentity.getState().phase === 'ready') askToNotify();
  return useIdentity.subscribe((state, previous) => {
    if (state.phase === 'ready' && previous.phase !== 'ready') askToNotify();
  });
}
