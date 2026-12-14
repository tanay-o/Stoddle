// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DEFAULT_NOTIFICATIONS,
  parseNotificationPrefs,
} from '../../src/domain/notificationPrefs';

test('everything is on to start with but the reading reminder', () => {
  expect(DEFAULT_NOTIFICATIONS).toEqual({
    messages: true,
    circleChats: true,
    meetups: true,
    requests: true,
    readingReminder: false,
    previews: true,
    listenInBackground: true,
    reminderMinutes: 1200,
  });
});

test('a reminder time that is not a minute of the day keeps 8 pm', () => {
  for (const bad of [-1, 1440, 12.5, '"600"', 'null'])
    expect(
      parseNotificationPrefs(`{"reminderMinutes":${bad}}`).reminderMinutes,
    ).toBe(1200);
  expect(parseNotificationPrefs('{"reminderMinutes":0}').reminderMinutes).toBe(0);
});

test('saved choices are read back, and anything missing or odd keeps its default', () => {
  expect(parseNotificationPrefs(null)).toEqual(DEFAULT_NOTIFICATIONS);
  expect(parseNotificationPrefs('not json')).toEqual(DEFAULT_NOTIFICATIONS);
  expect(parseNotificationPrefs('null')).toEqual(DEFAULT_NOTIFICATIONS);
  expect(
    parseNotificationPrefs('{"messages":false,"readingReminder":true,"meetups":"no"}'),
  ).toEqual({ ...DEFAULT_NOTIFICATIONS, messages: false, readingReminder: true });
});
