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
    'Appearance, haptics, celebrations, the dial, the opening tab and notification choices go back to how a new phone has them. Internet lookups ask each time, Visible nearby turns off and Remember people nearby turns on. Your books, circles, messages and profiles stay.',
  action: {
    title: 'Reset Settings',
    destructive: true,
    onPress: () => {
      resetSettings().catch(warn);
    },
  },
};

const RESET_PHONE: Confirmation = {
  message:
    "Every circle and message on this phone will be deleted, and it gets a new address. You can't undo this.",
  action: {
    title: 'Reset Phone',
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
      <Group footer="Puts your settings back to their defaults. Nothing you've read or written is deleted.">
        <Row
          title="Reset settings"
          tone="danger"
          centered
          onPress={() => ask(RESET_SETTINGS)}
        />
      </Group>
      <Group footer="Deletes every circle and message on this phone and gives it a new address.">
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
