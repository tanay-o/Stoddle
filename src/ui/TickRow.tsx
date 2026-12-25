// SPDX-License-Identifier: AGPL-3.0-or-later
/** A row with a tick (1.2): any number of a list can be ticked, unlike the choices of `Row`. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { CheckIcon } from './icons';
import { makeStyles, radius, sizes, spacing, useColors } from './theme';

export function TickRow({
  title,
  subtitle,
  ticked,
  onChange,
}: {
  title: string;
  subtitle?: string;
  ticked: boolean;
  onChange: (ticked: boolean) => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
      accessibilityState={{ checked: ticked }}
      onPress={() => onChange(!ticked)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Tick on={ticked} />
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

/** The round itself, for a tile that can be ticked too. */
export function Tick({ on }: { on: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.tick, on && styles.on]}>
      {on ? <CheckIcon color={colors.onAccent} size={16} /> : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
  },
  pressed: { backgroundColor: colors.pressed },
  text: { flex: 1, gap: 2 },
  title: { ...type.body, color: colors.ink },
  subtitle: { ...type.footnote, color: colors.faded },
  tick: {
    width: 24,
    height: 24,
    borderRadius: radius.capsule,
    borderWidth: 1.5,
    borderColor: colors.faint,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: colors.buckram, borderColor: colors.buckram },
}));
