// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Log's stats as two grids of tiles inside View more: This book (speed, words per minute, pace,
 * projected finish) and Your reading (this week, streak, the goals, and minutes per week).
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { BookStats } from '../../domain/library';
import { goalLabel } from '../../domain/goalQuestions';
import { GOAL_KINDS } from '../../domain/goals';
import { useGoalsPage } from '../../stores/goalsPage';
import { formatDate } from '../../ui/format';
import { CheckIcon } from '../../ui/icons';
import { ProgressBar } from '../../ui/ProgressBar';
import { makeStyles, spacing, tabular, useColors } from '../../ui/theme';
import { WeeklyChart } from '../../ui/WeeklyChart';
import { useGoalProgress } from '../goals/useGoalProgress';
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
}: {
  minutesThisWeek: number;
  streak: number;
  weekly: React.ComponentProps<typeof WeeklyChart>['bars'];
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
        <GoalsTile />,
        <View style={styles.flex}>
          <Tile wide label="Minutes per week, every book">
            <WeeklyChart bars={weekly} />
          </Tile>
        </View>,
      ]}
    />
  );
}

/** The goals that are set (F22), each with its count and a bar; one reached gets a tick. */
function GoalsTile() {
  const styles = useStyles();
  const colors = useColors();
  const { goals, progress, year } = useGoalProgress();
  const set = GOAL_KINDS.filter(kind => goals[kind] !== null);
  const finished = `${booksText(progress.books)} finished in ${year}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        set.length === 0
          ? `Set a reading goal. ${finished}`
          : `Goals. ${set
              .map(
                kind =>
                  `${goalLabel(kind, year)}: ${progress[kind]} of ${
                    goals[kind]
                  }`,
              )
              .join('. ')}. Change your goals`
      }
      onPress={() => useGoalsPage.getState().show()}
      style={({ pressed }) => [styles.flex, pressed && styles.pressed]}
    >
      <Tile wide label="Goals">
        {set.length === 0 ? (
          <>
            <Text style={styles.link}>Set a reading goal</Text>
            <Text style={styles.quiet}>{finished}</Text>
          </>
        ) : (
          <View style={styles.goals}>
            {set.map(kind => (
              <View key={kind} style={styles.goalRow}>
                <View style={styles.goalLine}>
                  <Text style={styles.goalName}>{goalLabel(kind, year)}</Text>
                  <Text style={styles.goal}>
                    {`${progress[kind]} of ${goals[kind]}`}
                  </Text>
                  {progress[kind] >= goals[kind]! && (
                    <CheckIcon color={colors.buckram} size={16} />
                  )}
                </View>
                <ProgressBar value={progress[kind] / goals[kind]!} />
              </View>
            ))}
          </View>
        )}
      </Tile>
    </Pressable>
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
  goals: { gap: spacing.md },
  goalRow: { gap: spacing.sm },
  goalLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  goalName: { ...type.subhead, color: colors.ink, flex: 1 },
  goal: { ...type.headline, ...tabular, color: colors.ink },
  pressed: { opacity: 0.7 },
}));
