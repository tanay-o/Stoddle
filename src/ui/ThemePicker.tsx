// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The theme rows and the System / Light / Dark choice of Settings → Appearance. Setup's Theme page
 * has the same choices on its own cards. A pick applies at once and is kept on this phone only.
 */
import React from 'react';
import { View, useColorScheme } from 'react-native';

import { THEMES } from '../domain/look';
import type { ThemeName } from '../domain/look';
import { useAppearance } from '../stores/appearance';
import type { AppearanceChoice } from '../stores/appearance';
import { Group, Row } from './Group';
import { SegmentedControl } from './SegmentedControl';
import { makeStyles, paletteFor, sizes, spacing, themes } from './theme';

export const APPEARANCE_OPTIONS: { value: AppearanceChoice; label: string }[] =
  [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

/** A failed save still shows the choice; it just won't survive a relaunch. */
const warn = (error: unknown) => console.warn('[look]', error);

export function ThemePicker() {
  const styles = useStyles();
  const look = useAppearance();
  return (
    <>
      <Group header="Theme">
        {THEMES.map(name => (
          <Row
            key={name}
            title={themes[name].label}
            left={<ThemeDots theme={name} />}
            selected={name === look.theme}
            onPress={() => look.chooseTheme(name).catch(warn)}
          />
        ))}
      </Group>

      <Group
        header="Appearance"
        footer="System goes light or dark with your phone."
      >
        <View style={styles.padded}>
          <SegmentedControl
            options={APPEARANCE_OPTIONS}
            value={look.choice}
            onChange={choice => look.choose(choice).catch(warn)}
          />
        </View>
      </Group>
    </>
  );
}

/** A theme's three colours: its page, its accent and its soft third. Sky shows its blue as given. */
export function ThemeDots({ theme }: { theme: ThemeName }) {
  const styles = useStyles();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const sample = paletteFor(scheme, 'buckram', theme);
  const shown = [
    sample.paper,
    theme === 'sky' && scheme === 'light' ? sample.gilt : sample.buckram,
    sample.buckramSoft,
  ];
  return (
    <View style={styles.dots}>
      {shown.map((colour, index) => (
        <View key={index} style={[styles.dot, { backgroundColor: colour }]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  padded: { padding: spacing.sm },
  dots: { flexDirection: 'row' },
  /** Overlapped a little, each ringed so a page colour shows on the row. */
  dot: {
    width: sizes.rowIcon,
    height: sizes.rowIcon,
    borderRadius: sizes.rowIcon / 2,
    borderWidth: 1,
    borderColor: colors.faint,
    marginRight: -spacing.xs - 2,
  },
}));
