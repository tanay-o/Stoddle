// SPDX-License-Identifier: AGPL-3.0-or-later
/** The phone's local notifications, as the app uses them. */
import type { NotifyTarget, Post } from '../domain/notify';
import type { Scheduled } from '../domain/reminders';

export type NotifyPermission = 'allowed' | 'denied' | 'notAsked';

/** Whose pending notifications a call replaces. `demo:` is the demo's samples. */
export type ScheduledPrefix = 'meetup:' | 'reading:' | 'demo:' | 'loan:';

/** Long work shown while it runs (2026-12-16): cover downloads, or an import's book details. */
export interface Progress {
  title: string;
  body: string;
  done: number;
  total: number;
}

export interface Notifier {
  /**
   * Whether `progress` keeps the app running off screen: Android's foreground service. iOS has
   * no such thing, so its work pauses there instead.
   */
  readonly holdsInBackground: boolean;
  /**
   * Shows or updates the one progress notification, holding the app open off screen while it
   * shows; `null` takes it down and lets the app go. Never left behind (user's decision 2026-12-16).
   */
  progress(progress: Progress | null): Promise<void>;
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
