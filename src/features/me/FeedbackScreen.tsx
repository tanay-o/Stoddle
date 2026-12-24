// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → Haptics & Celebrations: what the app does when you touch it or reach something. */
import React from 'react';

import { useAppearance } from '../../stores/appearance';
import { SwitchRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { useColors } from '../../ui/theme';
import { SettingsPage } from './SettingsPage';

const warn = (error: unknown) => console.warn('[feedback]', error);

export function FeedbackScreen() {
  const colors = useColors();
  const look = useAppearance();
  return (
    <SettingsPage>
      <Group footer="Small taps you feel on the dial, the shelves and when something saves.">
        <SwitchRow
          title="Haptics"
          value={look.haptics}
          onChange={on => look.setHaptics(on).catch(warn)}
          trackOn={colors.buckram}
        />
      </Group>
      <Group footer="A little confetti when you finish a book, join a circle or reach your goal.">
        <SwitchRow
          title="Celebrations"
          value={look.celebrations}
          onChange={on => look.setCelebrations(on).catch(warn)}
          trackOn={colors.buckram}
        />
      </Group>
    </SettingsPage>
  );
}
