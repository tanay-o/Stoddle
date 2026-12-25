// SPDX-License-Identifier: AGPL-3.0-or-later
/** Setup's row of round icons (1.2): one for each thing it asks, filled in as they are answered. */
import React from 'react';
import type { ComponentType } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { SETUP_STEPS, stepOf } from '../../domain/setupFlow';
import type { SetupPage } from '../../domain/setupFlow';
import {
  BarcodeIcon,
  GlobeIcon,
  PaletteIcon,
  PersonIcon,
  PrintBookIcon,
  StarIcon,
  BluetoothIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';

const ICONS: Record<(typeof SETUP_STEPS)[number], ComponentType<IconProps>> = {
  name: PersonIcon,
  look: PaletteIcon,
  genres: PrintBookIcon,
  goals: StarIcon,
  internet: GlobeIcon,
  nearby: BluetoothIcon,
  book: BarcodeIcon,
};
export const STEP_SIZE = 40;

export function SetupSteps({ page }: { page: SetupPage }) {
  const colors = useColors();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const at = stepOf(page);
  const gaps = (SETUP_STEPS.length - 1) * spacing.sm;
  const size = Math.min(
    STEP_SIZE,
    (width - spacing.md * 2 - gaps) / SETUP_STEPS.length,
  );
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Step ${at + 1} of ${SETUP_STEPS.length}`}
      testID="setup-steps"
    >
      {SETUP_STEPS.map((step, i) => {
        const IconOf = ICONS[step];
        return (
          <View
            key={step}
            style={[
              styles.gem,
              { width: size, height: size, borderRadius: size / 2 },
              i < at && styles.done,
              i === at && styles.now,
            ]}
          >
            <IconOf
              size={sizes.searchIcon}
              color={
                i < at
                  ? colors.onAccent
                  : i === at
                  ? colors.buckram
                  : colors.faded
              }
            />
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  row: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  gem: {
    borderWidth: 1.5,
    borderColor: colors.rule,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  now: { borderWidth: 2, borderColor: colors.gilt },
  done: { backgroundColor: colors.buckram, borderColor: colors.buckram },
}));
