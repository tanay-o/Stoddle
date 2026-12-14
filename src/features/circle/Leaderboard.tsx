// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { leaderboard } from '../../domain/circleStats';
import type {
  LeaderboardMetric,
  CircleMemberStats,
  CircleSummary,
} from '../../domain/circleStats';
import { PersonAvatar } from '../PersonAvatar';
import { SegmentedControl } from '../../ui/SegmentedControl';
import {
  insets,
  makeStyles,
  radius,
  sizes,
  spacing,
  tabular,
} from '../../ui/theme';

const METRICS: { value: LeaderboardMetric; label: string }[] = [
  { value: 'progress', label: 'Progress' },
  { value: 'minutes', label: 'This week' },
  { value: 'streak', label: 'Streak' },
];

/** How long a row takes to move to its new place. Reanimated skips it with Reduce Motion on. */
const REORDER_MS = 250;
const RANK_WIDTH = 16;

function valueText(metric: LeaderboardMetric, value: number): string {
  if (metric === 'progress') return `${Math.round(value * 100)}%`;
  if (metric === 'minutes') return `${value} min`;
  return value === 1 ? '1 day' : `${value} days`;
}

function Stat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={`${value} ${label}`}
    >
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** How the circle is doing: how much is read, who is on schedule, and this week's minutes. */
export function CircleSummary({ summary }: { summary: CircleSummary }) {
  const styles = useStyles();
  return (
    <View style={styles.stats}>
      <Stat value={`${Math.round(summary.completion * 100)}%`} label="read" />
      <View style={styles.divider} />
      <Stat
        value={`${summary.onSchedule} of ${summary.visible}`}
        label="on schedule"
      />
      <View style={styles.divider} />
      <Stat value={String(summary.minutesThisWeek)} label="minutes this week" />
    </View>
  );
}

/** The circle leaderboard. Rows slide to their new places when the order changes. */
export function Leaderboard({
  members,
  me,
}: {
  members: CircleMemberStats[];
  me: string | null;
}) {
  const styles = useStyles();
  const [metric, setMetric] = useState<LeaderboardMetric>('progress');
  const rows = useMemo(() => leaderboard(members, metric), [members, metric]);
  return (
    <View style={styles.group}>
      <Text style={styles.header} accessibilityRole="header">
        Leaderboard
      </Text>
      <SegmentedControl options={METRICS} value={metric} onChange={setMetric} />
      {rows.length === 0 ? (
        <Text style={styles.footer}>Nobody is on the board yet.</Text>
      ) : (
        <View style={styles.card}>
          {rows.map((row, index) => {
            const mine = row.address === me;
            return (
              <Animated.View
                key={row.address}
                layout={LinearTransition.duration(REORDER_MS)}
                style={[styles.row, mine && styles.mine]}
                accessible
                accessibilityLabel={`${row.rank}. ${row.name}${
                  mine ? ', you' : ''
                }, ${valueText(metric, row.value)}`}
              >
                {index > 0 && <View style={styles.separator} />}
                <Text style={styles.rank}>{row.rank}</Text>
                <PersonAvatar name={row.name} address={row.address} />
                <Text style={styles.name} numberOfLines={1}>
                  {row.name}
                  {mine ? ' (you)' : ''}
                </Text>
                <Text style={styles.value}>{valueText(metric, row.value)}</Text>
              </Animated.View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  group: { gap: 6 },
  header: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  footer: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  stats: {
    flexDirection: 'row',
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.sm,
  },
  statValue: { ...type.title2, ...tabular, color: colors.ink },
  statLabel: { ...type.caption, color: colors.faded, textAlign: 'center' },
  divider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.rule,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.row,
    minHeight: sizes.row,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.leaf,
  },
  mine: { backgroundColor: colors.buckramSoft },
  separator: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: insets.avatar + RANK_WIDTH + spacing.row,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.rule,
  },
  rank: {
    fontFamily: fonts.semiBold,
    fontSize: type.body.fontSize,
    lineHeight: type.body.lineHeight,
    ...tabular,
    width: RANK_WIDTH,
    textAlign: 'right',
    color: colors.faded,
  },
  name: { ...type.body, flex: 1, color: colors.ink },
  value: { ...type.body, ...tabular, color: colors.faded },
}));
