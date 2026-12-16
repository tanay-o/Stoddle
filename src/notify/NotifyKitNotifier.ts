// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Local notifications through `react-native-notify-kit`. The library can download images and
 * attachments from a web address, so nothing here passes it one (a test holds it to that).
 */
import { Platform } from 'react-native';
import notifee, {
  AlarmType,
  AndroidForegroundServiceType,
  AndroidImportance,
  AuthorizationStatus,
  EventType,
  TriggerType,
} from 'react-native-notify-kit';
import type { Event, Notification } from 'react-native-notify-kit';

import type { NotifyChannel, NotifyTarget, Post } from '../domain/notify';
import type { Scheduled } from '../domain/reminders';
import type {
  Notifier,
  NotifyPermission,
  Progress,
  ScheduledPrefix,
} from './Notifier';

const CHANNELS: Record<NotifyChannel, { name: string; quiet?: true }> = {
  messages: { name: 'Messages' },
  circleChats: { name: 'Circle chats' },
  requests: { name: 'Friend requests and invites' },
  meetups: { name: 'Meetups' },
  reminder: { name: 'Reading reminder', quiet: true },
};
/** The quiet channel the progress notification uses (2026-12-16). */
const PROGRESS_CHANNEL = 'progress';
const PROGRESS_ID = 'progress';
/** `android/app/src/main/res/drawable/ic_notification.xml`. */
const SMALL_ICON = 'ic_notification';

function toNative(post: Post): Notification {
  return {
    id: post.id,
    title: post.title,
    body: post.body,
    data: { thread: post.threadId, target: JSON.stringify(post.target) },
    android: {
      channelId: post.channel,
      smallIcon: SMALL_ICON,
      pressAction: { id: 'default' },
    },
    ios: {
      threadId: post.threadId,
      sound: 'default',
      foregroundPresentationOptions: { banner: true, list: true, sound: true },
    },
  };
}

function targetOf(notification: Notification | undefined): NotifyTarget | null {
  const raw = notification?.data?.target;
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as NotifyTarget;
  } catch {
    return null;
  }
}

function permissionOf(status: AuthorizationStatus): NotifyPermission {
  if (status === AuthorizationStatus.NOT_DETERMINED) return 'notAsked';
  return status === AuthorizationStatus.DENIED ? 'denied' : 'allowed';
}

export class NotifyKitNotifier implements Notifier {
  /** Android's foreground service keeps the app running while progress shows; iOS has none. */
  readonly holdsInBackground = Platform.OS === 'android';
  private channels: Promise<unknown> | null = null;
  private progressChannel: Promise<unknown> | null = null;
  private serviceOn = false;
  private readonly listeners = new Set<(target: NotifyTarget) => void>();
  /** Taps that arrived before anything listened. */
  private waiting: NotifyTarget[] = [];
  private tookInitial = false;

  constructor() {
    const handle = async ({ type, detail }: Event) => {
      if (type === EventType.PRESS) this.opened(detail.notification);
    };
    // The foreground service runs for as long as its notification shows: `progress(null)` stops it.
    if (this.holdsInBackground)
      notifee.registerForegroundService(() => new Promise<void>(() => {}));
    // Android sends a tap to this one while the app is off screen, so it is set up at once.
    notifee.onBackgroundEvent(handle);
    notifee.onForegroundEvent(event => {
      handle(event).catch(error => console.warn('[notify]', error));
    });
  }

  async permission(): Promise<NotifyPermission> {
    const settings = await notifee.getNotificationSettings();
    return permissionOf(settings.authorizationStatus);
  }

  async request(): Promise<NotifyPermission> {
    const settings = await notifee.requestPermission();
    return permissionOf(settings.authorizationStatus);
  }

  async post(post: Post): Promise<void> {
    await this.ready();
    await notifee.displayNotification(toNative(post));
  }

  async replaceScheduled(
    prefix: ScheduledPrefix,
    next: Scheduled[],
  ): Promise<void> {
    await this.ready();
    const keep = new Set(next.map(n => n.id));
    const stale = (await notifee.getTriggerNotificationIds()).filter(
      id => id.startsWith(prefix) && !keep.has(id),
    );
    // The library reads an empty list as "all".
    if (stale.length > 0) await notifee.cancelTriggerNotifications(stale);
    for (const scheduled of next) {
      await notifee.createTriggerNotification(toNative(scheduled), {
        type: TriggerType.TIMESTAMP,
        timestamp: scheduled.at,
        // Inexact: a few minutes late is fine, and exact alarms need a permission.
        alarmManager: { type: AlarmType.SET_AND_ALLOW_WHILE_IDLE },
      });
    }
  }

  async clearThread(threadId: string): Promise<void> {
    const ids = (await notifee.getDisplayedNotifications())
      .filter(d => d.notification.data?.thread === threadId)
      .flatMap(d => (d.id ? [d.id] : []));
    if (ids.length > 0) await notifee.cancelDisplayedNotifications(ids);
  }

  async clearAll(): Promise<void> {
    await notifee.cancelAllNotifications();
  }

  async progress(progress: Progress | null): Promise<void> {
    if (!this.holdsInBackground) return;
    if (!progress) {
      if (!this.serviceOn) return;
      this.serviceOn = false;
      await notifee.stopForegroundService();
      await notifee.cancelNotification(PROGRESS_ID);
      return;
    }
    this.progressChannel ??= notifee
      .createChannel({
        id: PROGRESS_CHANNEL,
        name: 'Downloads',
        importance: AndroidImportance.LOW,
      })
      .catch(error => {
        this.progressChannel = null;
        throw error;
      });
    await this.progressChannel;
    this.serviceOn = true;
    await notifee.displayNotification({
      id: PROGRESS_ID,
      title: progress.title,
      body: progress.body,
      android: {
        channelId: PROGRESS_CHANNEL,
        smallIcon: SMALL_ICON,
        asForegroundService: true,
        foregroundServiceTypes: [
          AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
        ],
        ongoing: true,
        onlyAlertOnce: true,
        progress: {
          max: Math.max(progress.total, 1),
          current: Math.min(progress.done, progress.total),
        },
        pressAction: { id: 'default' },
      },
    });
  }

  async setBadge(count: number): Promise<void> {
    await notifee.setBadgeCount(count);
  }

  onOpen(fn: (target: NotifyTarget) => void): () => void {
    this.listeners.add(fn);
    for (const target of this.waiting.splice(0)) fn(target);
    if (!this.tookInitial) {
      this.tookInitial = true;
      notifee
        .getInitialNotification()
        .then(initial => initial && this.opened(initial.notification))
        .catch(error => console.warn('[notify]', error));
    }
    return () => this.listeners.delete(fn);
  }

  private opened(notification: Notification | undefined): void {
    const target = targetOf(notification);
    if (!target) return;
    if (this.listeners.size === 0) this.waiting.push(target);
    for (const listener of this.listeners) listener(target);
  }

  private ready(): Promise<unknown> {
    this.channels ??= Promise.all(
      Object.entries(CHANNELS).map(([id, { name, quiet }]) =>
        notifee.createChannel({
          id,
          name,
          importance: quiet
            ? AndroidImportance.DEFAULT
            : AndroidImportance.HIGH,
        }),
      ),
    ).catch(error => {
      this.channels = null;
      throw error;
    });
    return this.channels;
  }
}
