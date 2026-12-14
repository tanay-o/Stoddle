// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your profiles as pills above your picture on Me, each with its colour dot; + adds one. */
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { canAddProfile } from '../../domain/profiles';
import type { ReaderProfile } from '../../domain/profiles';
import { haptics } from '../../ui/haptics';
import { PlusIcon } from '../../ui/icons';
import {
  bindings,
  makeStyles,
  radius,
  spacing,
  useColors,
} from '../../ui/theme';

interface Props {
  profiles: ReaderProfile[];
  activeId: string | null;
  onSelect(id: string): void;
  onAdd(): void;
}

const DOT = 10;

export function ProfileSwitcher({
  profiles,
  activeId,
  onSelect,
  onAdd,
}: Props) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
    >
      {profiles.map(p => {
        const on = p.id === activeId;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="tab"
            accessibilityLabel={p.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptics.choose();
              onSelect(p.id);
            }}
            style={[styles.pill, on && styles.pillOn]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: bindings[p.colour].light },
              ]}
            />
            <Text style={[styles.label, on && styles.labelOn]}>{p.label}</Text>
          </Pressable>
        );
      })}
      {canAddProfile(profiles.length) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New profile"
          onPress={onAdd}
          style={styles.pill}
        >
          <PlusIcon color={colors.buckram} size={16} />
        </Pressable>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: { gap: spacing.sm, paddingHorizontal: spacing.md },
  pill: {
    minHeight: 36,
    paddingHorizontal: spacing.row,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.rule,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pillOn: { backgroundColor: colors.leaf, borderColor: colors.buckram },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  label: { ...type.subhead, color: colors.faded },
  labelOn: { color: colors.ink },
}));
