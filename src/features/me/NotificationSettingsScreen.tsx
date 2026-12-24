// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Notifications: what to be told about, the reading reminder, and listening in the
 * background. The phone is asked when a switch is first turned on.
 */
import React, { useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import type { NotificationSwitch } from '../../domain/notificationPrefs';
import { useNotificationPrefs } from '../../stores/notificationPrefs';
import { useNotifyPermission } from '../../stores/notifyPermission';
import { SwitchRow, TimeRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { useColors } from '../../ui/theme';
import { SettingsPage } from './SettingsPage';

export const LISTENING_FOOTER =
  'With this on, messages reach you when your circles are near, even with Stoddle in the background. Swiping the app away stops them. Off, circles wait until you open Stoddle. Reminders come either way.';

const FROM_PEOPLE: [NotificationSwitch, string][] = [
  ['messages', 'Messages'],
  ['circleChats', 'Circle chats'],
  ['meetups', 'Meetups'],
  ['requests', 'Friend requests and invites'],
  ['previews', 'Show previews'],
];

const warn = (error: unknown) => console.warn('[notifications]', error);
const openPhoneSettings = () => {
  Linking.openSettings().catch(warn);
};

export function NotificationSettingsScreen() {
  const colors = useColors();
  const choices = useNotificationPrefs(state => state.choices);
  const permission = useNotifyPermission(state => state.state);
  const [timeOpen, setTimeOpen] = useState(false);

  useEffect(() => {
    const check = () => useNotifyPermission.getState().refresh().catch(warn);
    check();
    // Coming back from the phone's Settings, where this is changed.
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') check();
    });
    return () => listener.remove();
  }, []);

  const row = (key: NotificationSwitch, title: string) => (
    <SwitchRow
      key={key}
      title={title}
      value={choices[key]}
      onChange={on => {
        useNotificationPrefs.getState().set(key, on).catch(warn);
        // Previews only changes the words, so it is no reason to ask.
        if (on && key !== 'previews')
          useNotifyPermission.getState().allow().catch(warn);
      }}
      trackOn={colors.buckram}
    />
  );

  return (
    <SettingsPage>
      {permission === 'denied' && (
        <Group>
          <Row title="Stoddle can't send notifications" />
          <Row
            title="Open Settings"
            tone="accent"
            centered
            onPress={openPhoneSettings}
          />
        </Group>
      )}
      <Group header="From your circles and people">
        {FROM_PEOPLE.map(([key, title]) => row(key, title))}
      </Group>
      <Group header="For yourself">
        {row('readingReminder', 'Reading reminder')}
        {choices.readingReminder && (
          <TimeRow
            label="Time"
            value={choices.reminderMinutes}
            onChange={minutes => {
              useNotificationPrefs
                .getState()
                .setReminderTime(minutes)
                .catch(warn);
            }}
            open={timeOpen}
            onToggle={() => setTimeOpen(open => !open)}
          />
        )}
      </Group>
      <Group header="In the background" footer={LISTENING_FOOTER}>
        {row('listenInBackground', 'Listen for messages in the background')}
      </Group>
      {Platform.OS === 'android' && (
        <Group footer="Some phones close apps to save battery. This lets Stoddle keep listening.">
          <Row
            title="Allow background activity"
            tone="accent"
            centered
            onPress={openPhoneSettings}
          />
        </Group>
      )}
    </SettingsPage>
  );
}
