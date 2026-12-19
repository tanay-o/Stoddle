// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → General: about the app, what it keeps, where it opens, and the resets. */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Group, Row } from '../../ui/Group';
import { useStartTab } from '../useStartTab';
import type { MeParams } from './MeNavigator';
import { SettingsPage } from './SettingsPage';

export function GeneralScreen({
  navigation,
}: NativeStackScreenProps<MeParams, 'General'>) {
  const opening = useStartTab();
  return (
    <SettingsPage>
      <Group>
        <Row
          title="About"
          chevron
          onPress={() => navigation.navigate('AboutApp')}
        />
        <Row
          title="Storage"
          chevron
          onPress={() => navigation.navigate('Storage')}
        />
      </Group>
      <Group>
        <Row
          title="Send feedback"
          chevron
          onPress={() => navigation.navigate('SendFeedback')}
        />
      </Group>
      <Group>
        <Row
          title="Opening tab"
          value={opening}
          chevron
          onPress={() => navigation.navigate('OpeningTab')}
        />
      </Group>
      <Group>
        <Row
          title="Reset"
          chevron
          onPress={() => navigation.navigate('Reset')}
        />
      </Group>
    </SettingsPage>
  );
}
