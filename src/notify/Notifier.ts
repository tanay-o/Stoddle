// SPDX-License-Identifier: AGPL-3.0-or-later
/** The phone's local notifications, as the app uses them. */
import type { NotifyTarget, Post } from '../domain/notify';
import type { Scheduled } from '../domain/reminders';

export type NotifyPermission = 'allowed' | 'denied' | 'notAsked';

/** Whose pending notifications a call replaces. `demo:` is the demo's samples. */
export type ScheduledPrefix = 'meetup:' | 'reading:' | 'demo:' | 'loan:';

export interface Notifier {
  permission(): Promise<NotifyPermission>;
  /** Shows the phone's prompt if it still can. */
  request(): Promise<NotifyPermission>;
  post(post: Post): Promise<void>;
  /** Cancels pending ones whose id starts with `prefix` and is not in `next`, then schedules `next`. */
  replaceScheduled(prefix: ScheduledPrefix, next: Scheduled[]): Promise<void>;
  /** Takes down what is shown for a thread. */
  clearThread(threadId: string): Promise<void>;
  /** Takes down everything shown and cancels everything scheduled. */
  clearAll(): Promise<void>;
  setBadge(count: number): Promise<void>;
  /** Taps on notifications, including any that happened before this was called. */
  onOpen(fn: (target: NotifyTarget) => void): () => void;
}
