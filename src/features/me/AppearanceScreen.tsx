// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Appearance: the theme, light or dark, the dial and the intro animations. Everything
 * here is kept on this phone only. Each theme has its own accent; there is none to pick.
 */
import React from 'react';
import { Text, View } from 'react-native';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAppearance } from '../../stores/appearance';
import { useDialGems } from '../../stores/gems';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { MeTabIcon } from '../../ui/TabIcons';
import { ThemePicker } from '../../ui/ThemePicker';
import {
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';
import type { MeParams } from './MeNavigator';
import { SettingsPage } from './SettingsPage';

/** A failed save still shows the choice; it just won't survive a relaunch. */
const warn = (error: unknown) => console.warn('[look]', error);

export function AppearanceScreen({
  navigation,
}: NativeStackScreenProps<MeParams, 'Appearance'>) {
  const gemCount = useDialGems().length;
  const colors = useColors();
  const look = useAppearance();

  return (
    <SettingsPage>
      <Preview />

      <ThemePicker />

      <Group>
        <Row
          title="Dial"
          value={gemCount === 1 ? '1 gem' : `${gemCount} gems`}
          chevron
          onPress={() => navigation.navigate('Dial')}
        />
      </Group>

      <Group footer="After you first set up, the dial fans out once to show it holds the tabs.">
        <SwitchRow
          title="Intro animations"
          value={look.dialIntro}
          onChange={on => look.setDialIntro(on).catch(warn)}
          trackOn={colors.buckram}
        />
      </Group>
    </SettingsPage>
  );
}

/** A small sample of the look: the dial in the accent, and a title and a line in Vollkorn. */
function Preview() {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      style={styles.preview}
      accessible
      accessibilityLabel="Preview of the look"
    >
      <View style={styles.dial}>
        <MeTabIcon
          color={colors.buckram}
          size={sizes.dialIcon}
          focused
          play={0}
        />
      </View>
      <View style={styles.previewText}>
        <Text style={styles.previewTitle}>Chapter One</Text>
        <Text style={styles.previewLine} numberOfLines={2}>
          Every circle starts on page one, together.
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.card,
    backgroundColor: colors.highlight,
    borderRadius: radius.md,
  },
  dial: {
    width: sizes.dial,
    height: sizes.dial,
    borderRadius: sizes.dial / 2,
    borderWidth: 2,
    borderColor: colors.buckram,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewText: { flex: 1, gap: spacing.xs },
  previewTitle: { ...type.title2, color: colors.ink },
  previewLine: { ...type.bodySerif, color: colors.faded },
}));
