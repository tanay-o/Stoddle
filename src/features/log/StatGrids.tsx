// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Log's stats as two grids of tiles inside View more: This book (speed, words per minute, pace,
 * projected finish) and Your reading (this week, streak, the yearly goal, and minutes per week).
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { BookStats } from '../../domain/library';
import { formatDate } from '../../ui/format';
import { ProgressBar } from '../../ui/ProgressBar';
import { makeStyles, spacing, tabular } from '../../ui/theme';
import { WeeklyChart } from '../../ui/WeeklyChart';
import { Tile } from './BookTiles';

const round1 = (n: number) => Math.round(n * 10) / 10;
const NOT_YET = 'Not enough yet';
const booksText = (count: number) =>
  count === 1 ? '1 book' : `${count} books`;

/** A titled grid: tiles two to a row, a wide tile on a row of its own. */
export function Grid({ title, rows }: { title: string; rows: ReactNode[] }) {
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      <Text style={styles.header} accessibilityRole="header">
        {title}
      </Text>
      {rows.map((row, index) => (
        <View key={index} style={styles.row}>
          {row}
        </View>
      ))}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <Tile label={label}>
      <Text
        style={value === NOT_YET ? styles.quiet : styles.value}
        numberOfLines={2}
      >
        {value}
      </Text>
    </Tile>
  );
}

export function BookStatsGrid({
  stats,
}: {
  stats: Pick<
    BookStats,
    'speed' | 'wordsPerMinute' | 'pace' | 'projectedFinish'
  >;
}) {
  return (
    <Grid
      title="This book"
      rows={[
        <>
          <Stat
            label="Speed"
            value={
              stats.speed === null
                ? NOT_YET
                : `${Math.round(stats.speed)} pages an hour`
            }
          />
          <Stat
            label="Words per minute"
            value={
              stats.wordsPerMinute === null
                ? NOT_YET
                : `About ${stats.wordsPerMinute}`
            }
          />
        </>,
        <>
          <Stat label="Pace" value={`${round1(stats.pace)} pages a day`} />
          <Stat
            label="Likely finish"
            value={
              stats.projectedFinish === null
                ? NOT_YET
                : formatDate(stats.projectedFinish)
            }
          />
        </>,
      ]}
    />
  );
}

export function ReadingStatsGrid({
  minutesThisWeek,
  streak,
  weekly,
  year,
  finishedThisYear,
  goal,
  onGoal,
}: {
  minutesThisWeek: number;
  streak: number;
  weekly: React.ComponentProps<typeof WeeklyChart>['bars'];
  year: number;
  finishedThisYear: number;
  goal: number | null;
  /** Sets or changes the yearly goal. */
  onGoal: () => void;
}) {
  const styles = useStyles();
  return (
    <Grid
      title="Your reading"
      rows={[
        <>
          <Stat label="This week" value={`${minutesThisWeek} min`} />
          <Stat
            label="Streak"
            value={streak === 1 ? '1 day' : `${streak} days`}
          />
        </>,
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            goal === null
              ? `Set a goal for the year. ${booksText(
                  finishedThisYear,
                )} finished in ${year}`
              : `${year} goal: ${finishedThisYear} of ${booksText(
                  goal,
                )}. Change the goal`
          }
          onPress={onGoal}
          style={({ pressed }) => [styles.flex, pressed && styles.pressed]}
        >
          <Tile wide label={`${year} goal`}>
            {goal === null ? (
              <>
                <Text style={styles.link}>Set a goal for the year</Text>
                <Text style={styles.quiet}>
                  {`${booksText(finishedThisYear)} finished so far`}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.goal}>
                  {`${finishedThisYear} of ${booksText(goal)}`}
                </Text>
                <ProgressBar value={finishedThisYear / goal} />
              </>
            )}
          </Tile>
        </Pressable>,
        <View style={styles.flex}>
          <Tile wide label="Minutes per week, every book">
            <WeeklyChart bars={weekly} />
          </Tile>
        </View>,
      ]}
    />
  );
}

const useStyles = makeStyles((colors, type) => ({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  header: {
    ...type.footnote,
    color: colors.faded,
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  value: { ...type.subhead, color: colors.ink },
  quiet: { ...type.subhead, color: colors.faded },
  link: { ...type.subhead, color: colors.buckram },
  goal: { ...type.headline, ...tabular, color: colors.ink },
  pressed: { opacity: 0.7 },
}));
