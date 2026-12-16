// SPDX-License-Identifier: AGPL-3.0-or-later
/** An in-memory `Notifier` for tests: what was posted, what is pending, and the badge. */
import type { NotifyTarget, Post } from '../domain/notify';
import type { Scheduled } from '../domain/reminders';
import type {
  Notifier,
  NotifyPermission,
  Progress,
  ScheduledPrefix,
} from './Notifier';

export class FakeNotifier implements Notifier {
  state: NotifyPermission = 'allowed';
  /** What the phone answers when asked. */
  answer: NotifyPermission = 'allowed';
  asked = 0;
  posted: Post[] = [];
  scheduled = new Map<string, Scheduled>();
  clearedThreads: string[] = [];
  badge = 0;
  holdsInBackground = false;
  /** Every progress shown, in order; `null` when it was taken down. */
  progressShown: (Progress | null)[] = [];
  private readonly listeners = new Set<(target: NotifyTarget) => void>();

  async permission() {
    return this.state;
  }

  async request() {
    this.asked++;
    this.state = this.answer;
    return this.state;
  }

  async post(post: Post) {
    this.posted.push(post);
  }

  async replaceScheduled(prefix: ScheduledPrefix, next: Scheduled[]) {
    for (const id of this.scheduled.keys())
      if (id.startsWith(prefix)) this.scheduled.delete(id);
    for (const item of next) this.scheduled.set(item.id, item);
  }

  async clearThread(threadId: string) {
    this.clearedThreads.push(threadId);
    this.posted = this.posted.filter(p => p.threadId !== threadId);
  }

  async clearAll() {
    this.posted = [];
    this.scheduled.clear();
  }

  async progress(progress: Progress | null) {
    this.progressShown.push(progress);
  }

  /** The progress notification on screen now, if any. */
  get progressOn(): Progress | null {
    return this.progressShown[this.progressShown.length - 1] ?? null;
  }

  async setBadge(count: number) {
    this.badge = count;
  }

  onOpen(fn: (target: NotifyTarget) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** As if the reader tapped a notification. */
  tap(target: NotifyTarget) {
    for (const listener of this.listeners) listener(target);
  }
}
