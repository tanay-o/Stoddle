// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text, View } from 'react-native';

import { makeStyles, spacing, tabular } from './theme';

const BAR_AREA = 96;
/** Labels grow with the text size, but no further than a narrow column can hold. */
const LABEL_SCALE = 1.3;

export interface Bar {
  key: string;
  minutes: number;
  /** Under the bar; left out for none. */
  label?: string;
  /** In the accent, with its number and label in ink. */
  strong?: boolean;
}

/** Minutes as bars on one baseline, spoken as `summary`. */
export function BarChart({
  bars,
  summary,
  slim = false,
  firm = false,
}: {
  bars: Bar[];
  summary: string;
  /** Many bars, such as the 24 hours: closer together, with no number on top. */
  slim?: boolean;
  /** Quieter bars in a tone that stands clear of the card, for a chart whose shape matters. */
  firm?: boolean;
}) {
  const styles = useStyles();
  const max = Math.max(...bars.map(b => b.minutes), 1);
  return (
    <View
      accessible
      accessibilityLabel={summary}
      style={[styles.chart, slim && styles.slimChart]}
    >
      {bars.map(bar => {
        const height =
          bar.minutes === 0 ? 2 : Math.max(4, (bar.minutes / max) * BAR_AREA);
        return (
          <View key={bar.key} style={styles.column}>
            {slim ? null : (
              <Text
                style={[styles.value, bar.strong && styles.strongValue]}
                numberOfLines={1}
                maxFontSizeMultiplier={LABEL_SCALE}
              >
                {bar.minutes > 0 ? bar.minutes : ''}
              </Text>
            )}
            <View style={styles.area}>
              <View
                style={[
                  styles.bar,
                  slim && styles.slimBar,
                  { height },
                  bar.strong
                    ? styles.strongBar
                    : firm && bar.minutes > 0
                      ? styles.firmBar
                      : styles.quietBar,
                ]}
              />
            </View>
            {slim ? (
              // As wide as its own words, not the column, so "12" fits under a slim bar.
              <View style={styles.slimLabel}>
                <Text
                  style={styles.label}
                  maxFontSizeMultiplier={LABEL_SCALE}
                >
                  {bar.label ?? ' '}
                </Text>
              </View>
            ) : (
              <Text
                style={[styles.label, bar.strong && styles.strongLabel]}
                numberOfLines={1}
                maxFontSizeMultiplier={LABEL_SCALE}
              >
                {bar.label ?? ''}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs + 2 },
  slimChart: { gap: 2 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  area: { height: BAR_AREA, justifyContent: 'flex-end', alignSelf: 'stretch' },
  bar: { borderRadius: spacing.xs, alignSelf: 'stretch' },
  slimBar: { borderRadius: 2 },
  quietBar: { backgroundColor: colors.rule },
  firmBar: { backgroundColor: colors.faint },
  strongBar: { backgroundColor: colors.buckram },
  value: {
    ...type.caption,
    color: colors.faded,
    ...tabular,
  },
  strongValue: { color: colors.buckram, fontFamily: fonts.semiBold },
  label: { ...type.caption, color: colors.faded },
  slimLabel: { width: 40, alignItems: 'center', marginHorizontal: -20 },
  strongLabel: { color: colors.ink, fontFamily: fonts.semiBold },
}));
