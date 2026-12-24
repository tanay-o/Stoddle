// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings → What the demo shows (1.2): everything the demo adds, and where to try it. */
import React from 'react';
import { Text, View } from 'react-native';

import { DEMO_ADDS, DEMO_GUIDE } from '../../domain/demo';
import { Group } from '../../ui/Group';
import { makeStyles, spacing } from '../../ui/theme';
import { SettingsPage } from './SettingsPage';

export function DemoGuideScreen() {
  const styles = useStyles();
  return (
    <SettingsPage>
      {DEMO_GUIDE.map(({ header, rows }, i) => (
        <Group
          key={header}
          header={header}
          footer={i === DEMO_GUIDE.length - 1 ? DEMO_ADDS : undefined}
        >
          {rows.map(({ title, subtitle }) => (
            // Read whole, so not a Row, which stops after two lines.
            <View key={title} style={styles.row} accessible>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.about}>{subtitle}</Text>
            </View>
          ))}
        </Group>
      ))}
    </SettingsPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: { paddingHorizontal: spacing.md, paddingVertical: spacing.row, gap: 2 },
  title: { ...type.body, color: colors.ink },
  about: { ...type.footnote, color: colors.faded },
}));
