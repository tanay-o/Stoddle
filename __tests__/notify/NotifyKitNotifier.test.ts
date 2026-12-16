// SPDX-License-Identifier: AGPL-3.0-or-later
import notifee, { EventType } from 'react-native-notify-kit';

import type { Post } from '../../src/domain/notify';
import type { Scheduled } from '../../src/domain/reminders';
import { NotifyKitNotifier } from '../../src/notify/NotifyKitNotifier';

const api = jest.mocked(notifee);

const post: Post = {
  id: 'message:m1',
  channel: 'messages',
  title: 'Ana',
  body: 'https://example.invalid/picture.png',
  threadId: 'direct:demo1ana',
  target: { type: 'conversation', kind: 'direct', id: 'demo1ana' },
};
const reminder: Scheduled = {
  ...post,
  id: 'reading:2026-12-02',
  channel: 'reminder',
  at: Date.parse('2026-12-02T20:00:00Z'),
};

beforeEach(() => jest.clearAllMocks());

/** Everything the library was told, as one string. */
const sent = () =>
  JSON.stringify([
    api.displayNotification.mock.calls,
    api.createTriggerNotification.mock.calls,
  ]);

// The library downloads any image or attachment it is given an address for, so it is never
// given one: the app has no such internet call.
test('no field that makes the library download anything is ever passed', async () => {
  const notifier = new NotifyKitNotifier();
  await notifier.post(post);
  await notifier.replaceScheduled('reading:', [reminder]);
  for (const key of ['attachments', 'largeIcon', '"picture"', 'sound":"http', 'remote', 'communicationInfo'])
    expect(sent()).not.toContain(key);
});

test('a post goes to its own channel, with its thread and target', async () => {
  await new NotifyKitNotifier().post(post);
  expect(api.createChannel).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'messages', name: 'Messages' }),
  );
  expect(api.displayNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'message:m1',
      title: 'Ana',
      data: {
        thread: 'direct:demo1ana',
        target: JSON.stringify(post.target),
      },
      android: expect.objectContaining({ channelId: 'messages' }),
      ios: expect.objectContaining({ threadId: 'direct:demo1ana' }),
    }),
  );
});

test('there is one channel for each kind of notification', async () => {
  await new NotifyKitNotifier().post(post);
  expect(api.createChannel.mock.calls.map(([c]) => c.name)).toEqual([
    'Messages',
    'Circle chats',
    'Friend requests and invites',
    'Meetups',
    'Reading reminder',
  ]);
});

test('scheduling is inexact, and cancels only stale ones under its prefix', async () => {
  api.getTriggerNotificationIds.mockResolvedValueOnce([
    'reading:2026-12-01',
    'reading:2026-12-02',
    'meetup:c1:e1:0',
  ]);
  await new NotifyKitNotifier().replaceScheduled('reading:', [reminder]);
  expect(api.cancelTriggerNotifications).toHaveBeenCalledWith([
    'reading:2026-12-01',
  ]);
  expect(api.createTriggerNotification).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'reading:2026-12-02' }),
    { type: 0, timestamp: reminder.at, alarmManager: { type: 1 } },
  );
});

test('with nothing stale it cancels nothing: an empty list would cancel everything', async () => {
  await new NotifyKitNotifier().replaceScheduled('meetup:', []);
  await new NotifyKitNotifier().clearThread('direct:nobody');
  expect(api.cancelTriggerNotifications).not.toHaveBeenCalled();
  expect(api.cancelDisplayedNotifications).not.toHaveBeenCalled();
});

test('clearing a thread clears what is shown for it', async () => {
  api.getDisplayedNotifications.mockResolvedValueOnce([
    { id: 'a', notification: { data: { thread: 'direct:demo1ana' } } },
    { id: 'b', notification: { data: { thread: 'requests' } } },
  ] as never);
  await new NotifyKitNotifier().clearThread('direct:demo1ana');
  expect(api.cancelDisplayedNotifications).toHaveBeenCalledWith(['a']);
});

test('a tap hands back its target, including the one that opened the app', async () => {
  const target = JSON.stringify(post.target);
  api.getInitialNotification.mockResolvedValueOnce({
    notification: { id: 'x', data: { target } },
  } as never);
  const opened = jest.fn();
  const notifier = new NotifyKitNotifier();
  notifier.onOpen(opened);
  await new Promise<void>(resolve => setImmediate(resolve));
  expect(opened).toHaveBeenCalledWith(post.target);

  // Tapped while the app was in the background.
  const background = api.onBackgroundEvent.mock.calls[0]?.[0];
  await background?.({
    type: EventType.PRESS,
    detail: {
      notification: { id: 'y', data: { target: '{"type":"log"}' } },
    },
  });
  expect(opened).toHaveBeenLastCalledWith({ type: 'log' });
});

test('permission reads as allowed, denied or not asked', async () => {
  const notifier = new NotifyKitNotifier();
  for (const [status, expected] of [
    [-1, 'notAsked'],
    [0, 'denied'],
    [1, 'allowed'],
    [2, 'allowed'],
  ] as const) {
    api.getNotificationSettings.mockResolvedValueOnce({
      authorizationStatus: status,
    } as never);
    expect(await notifier.permission()).toBe(expected);
  }
});

describe('the progress notification (2026-12-16)', () => {
  const { Platform } = jest.requireActual('react-native');

  test('on Android it is a quiet foreground service with a bar, and comes down when told', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    const notifier = new NotifyKitNotifier();
    Platform.OS = os;
    expect(notifier.holdsInBackground).toBe(true);
    expect(api.registerForegroundService).toHaveBeenCalled();
    await notifier.progress({
      title: 'Getting covers',
      body: '4 of 40',
      done: 3,
      total: 40,
    });
    const shown = api.displayNotification.mock.calls[0][0];
    expect(shown).toMatchObject({
      id: 'progress',
      title: 'Getting covers',
      body: '4 of 40',
      android: {
        channelId: 'progress',
        asForegroundService: true,
        ongoing: true,
        onlyAlertOnce: true,
        progress: { max: 40, current: 3 },
      },
    });
    await notifier.progress(null);
    expect(api.stopForegroundService).toHaveBeenCalled();
    expect(api.cancelNotification).toHaveBeenCalledWith('progress');
  });

  test('on iOS it shows nothing: the work waits off screen instead', async () => {
    const os = Platform.OS;
    Platform.OS = 'ios';
    const notifier = new NotifyKitNotifier();
    Platform.OS = os;
    expect(notifier.holdsInBackground).toBe(false);
    await notifier.progress({ title: 'x', body: 'y', done: 0, total: 5 });
    expect(api.displayNotification).not.toHaveBeenCalled();
  });
});
