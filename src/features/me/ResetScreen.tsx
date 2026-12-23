// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → General → Reset: your settings back to their defaults, or the whole phone. */
import React from 'react';

import { useIdentity } from '../../stores/identity';
import { resetSettings } from '../../stores/resetSettings';
import { Group, Row } from '../../ui/Group';
import { useConfirm } from '../../ui/useConfirm';
import type { Confirmation } from '../../ui/useConfirm';
import { SettingsPage } from './SettingsPage';

const warn = (error: unknown) => console.warn('[reset]', error);

const RESET_SETTINGS: Confirmation = {
  message:
    'Appearance, haptics, celebrations, the dial, the opening tab and notifications go back to how they came. Internet lookups ask each time again, Visible nearby turns off and Remember people nearby turns on. Your books, circles, messages and profiles stay.',
  action: {
    title: 'Reset settings',
    destructive: true,
    onPress: () => {
      resetSettings().catch(warn);
    },
  },
};

const RESET_PHONE: Confirmation = {
  message:
    "Everything in Stoddle on this phone will be deleted: your books, sessions, notes, profiles, circles and messages. You can't undo this. To keep your reading, use Export your data first.",
  action: {
    title: 'Delete everything',
    destructive: true,
    onPress: () => {
      useIdentity.getState().reset().catch(warn);
    },
  },
};

export function ResetScreen() {
  const { ask, sheet } = useConfirm();
  return (
    <SettingsPage>
      <Group footer="Puts your settings back to how they came. Nothing you've read or written is deleted.">
        <Row
          title="Reset settings"
          tone="danger"
          centered
          onPress={() => ask(RESET_SETTINGS)}
        />
      </Group>
      <Group footer="Deletes everything in Stoddle on this phone: books, sessions, notes, profiles, circles and messages.">
        <Row
          title="Reset this phone"
          tone="danger"
          centered
          onPress={() => ask(RESET_PHONE)}
        />
      </Group>
      {sheet}
    </SettingsPage>
  );
}
