// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → General → Opening tab. */
import React from 'react';

import { GEMS } from '../../domain/gems';
import { useAppearance } from '../../stores/appearance';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { tabLabel } from '../tabBadges';
import { useDialTabs, useStartTab } from '../useStartTab';
import { SettingsPage } from './SettingsPage';

const warn = (error: unknown) => console.warn('[opening tab]', error);

export function OpeningTabScreen() {
  const onDial = useDialTabs();
  const opening = useStartTab();
  // Log is always offered: it is what the app falls back to.
  const tabs = GEMS.map(gem => gem.route).filter(
    tab => tab === 'Log' || onDial.includes(tab),
  );
  return (
    <SettingsPage>
      <Group footer="The tab the app opens on next time. If you take it off the dial, the app opens on Shelf.">
        {tabs.map(tab => (
          <Row
            key={tab}
            title={tabLabel(tab)}
            selected={tab === opening}
            onPress={() => {
              haptics.choose();
              useAppearance.getState().setOpeningTab(tab).catch(warn);
            }}
          />
        ))}
      </Group>
    </SettingsPage>
  );
}
