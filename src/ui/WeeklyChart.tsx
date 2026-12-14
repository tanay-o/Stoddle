// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, spacing, tabular } from './theme';

const BAR_AREA = 96;

/** The last 8 ISO weeks of minutes as bars, oldest first; the current week is highlighted. */
export function WeeklyChart({
  bars,
}: {
  bars: { week: string; minutes: number }[];
}) {
  const styles = useStyles();
  const max = Math.max(...bars.map(b => b.minutes), 1);
  const summary = bars
    .map(b => `${b.week.slice(-3)} ${b.minutes} minutes`)
    .join(', ');
  return (
    <View
      accessible
      accessibilityLabel={`Minutes read per week: ${summary}`}
      style={styles.chart}
    >
      {bars.map((bar, index) => {
        const current = index === bars.length - 1;
        const height =
          bar.minutes === 0 ? 2 : Math.max(4, (bar.minutes / max) * BAR_AREA);
        return (
          <View key={bar.week} style={styles.column}>
            <Text
              style={[styles.value, current && styles.currentValue]}
              numberOfLines={1}
            >
              {bar.minutes > 0 ? bar.minutes : ''}
            </Text>
            <View style={styles.area}>
              <View
                style={[
                  styles.bar,
                  { height },
                  current ? styles.currentBar : styles.pastBar,
                ]}
              />
            </View>
            <Text style={[styles.label, current && styles.currentLabel]}>
              {bar.week.slice(-3)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs + 2 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  area: { height: BAR_AREA, justifyContent: 'flex-end', alignSelf: 'stretch' },
  bar: { borderRadius: spacing.xs, alignSelf: 'stretch' },
  pastBar: { backgroundColor: colors.rule },
  currentBar: { backgroundColor: colors.buckram },
  value: {
    ...type.caption,
    color: colors.faded,
    ...tabular,
  },
  currentValue: { color: colors.buckram, fontFamily: fonts.semiBold },
  label: { ...type.caption, color: colors.faded },
  currentLabel: { color: colors.ink, fontFamily: fonts.semiBold },
}));
