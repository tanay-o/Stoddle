// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reading stats (1.1, F15), opened from the three numbers on Me: what the last 12 weeks say about
 * how you read. Rhythm is the days and hours you read; Depth is how long you sit and how fast you
 * go in short, medium and long sittings. Worked out on this phone; nothing is shared.
 */
import React, { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import {
  STATS_WEEKS,
  busiestHours,
  depth,
  rhythmDays,
  rhythmHours,
} from '../../domain/readingStats';
import type { SittingLength } from '../../domain/readingStats';
import { useLibrary } from '../../stores/library';
import { deviceTimeZone } from '../../stores/stats';
import { BarChart } from '../../ui/BarChart';
import { formatHour, formatMinutes } from '../../ui/format';
import { makeStyles, radius, spacing, tabular } from '../../ui/theme';
import { SettingsPage } from './SettingsPage';

const NOT_YET = 'Not enough yet';
const TIMED = 'From sessions you timed.';
const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const LENGTHS: Record<SittingLength, { name: string; range: string }> = {
  short: { name: 'Short', range: 'under 20 min' },
  medium: { name: 'Medium', range: '20 to 45 min' },
  long: { name: 'Long', range: 'over 45 min' },
};

/** Whether `hour` lies from `from` up to `to`, over midnight too. */
const within = (hour: number, { from, to }: { from: number; to: number }) =>
  from < to ? hour >= from && hour < to : hour >= from || hour < to;

export function ReadingStatsScreen() {
  const styles = useStyles();
  const sessions = useLibrary(state => state.sessions);
  const { days, hours, sitting } = useMemo(() => {
    const now = Date.now();
    const timeZone = deviceTimeZone();
    return {
      days: rhythmDays(sessions, now, timeZone),
      hours: rhythmHours(sessions, now, timeZone),
      sitting: depth(sessions, now, timeZone),
    };
  }, [sessions]);
  const usualHours = busiestHours(hours.minutes);
  const fastest = Math.max(...sitting.pace.map(p => p.pagesPerHour ?? 0), 1);

  return (
    <SettingsPage>
      <Text
        style={styles.period}
      >{`The last ${STATS_WEEKS} weeks`}</Text>

      <Section title="Rhythm">
        <Card
          label="Days"
          says={
            days.busiest === null
              ? null
              : `You read most on ${WEEKDAYS[days.busiest]}s`
          }
          hint="Shows after you read on three days."
        >
          <BarChart
            summary={`Minutes read by day: ${days.minutes
              .map((minutes, day) => `${WEEKDAYS[day]} ${minutes}`)
              .join(', ')}`}
            bars={days.minutes.map((minutes, day) => ({
              key: WEEKDAYS[day]!,
              minutes,
              label: WEEKDAYS[day]!.slice(0, 1),
              strong: day === days.busiest,
            }))}
          />
        </Card>
        <Card
          label="Hours"
          says={
            !hours.enough
              ? null
              : usualHours
                ? `Mostly ${formatHour(usualHours.from)} to ${formatHour(
                    usualHours.to,
                  )}`
                : 'Spread through the day'
          }
          note={TIMED}
          hint="Shows after three sessions with the timer."
        >
          <BarChart
            slim
            summary={`Minutes read by hour: ${hours.minutes
              .map((minutes, hour) => ({ minutes, hour }))
              .filter(({ minutes }) => minutes > 0)
              .map(
                ({ minutes, hour }) => `${formatHour(hour)} ${minutes} minutes`,
              )
              .join(', ')}`}
            bars={hours.minutes.map((minutes, hour) => ({
              key: String(hour),
              minutes,
              label: hour % 6 === 0 ? String(hour) : undefined,
              strong: usualHours !== null && within(hour, usualHours),
            }))}
          />
        </Card>
      </Section>

      <Section title="Depth" note={TIMED}>
        <View style={styles.row}>
          <Figure label="Usual sitting" minutes={sitting.usual} />
          <Figure label="Longest sitting" minutes={sitting.longest} />
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Pages an hour</Text>
          {sitting.pace.map(({ length, pagesPerHour }) => {
            const { name, range } = LENGTHS[length];
            const pages =
              pagesPerHour === null ? null : Math.round(pagesPerHour);
            return (
              <View
                key={length}
                accessible
                accessibilityLabel={`${name} sittings, ${range}: ${
                  pages === null ? NOT_YET : `${pages} pages an hour`
                }`}
                style={styles.pace}
              >
                <View style={styles.paceText}>
                  <Text style={styles.paceName}>
                    {name}
                    <Text style={styles.quiet}>{`  ${range}`}</Text>
                  </Text>
                  <Text style={pages === null ? styles.quiet : styles.paceValue}>
                    {pages === null ? NOT_YET : pages}
                  </Text>
                </View>
                {pagesPerHour === null ? null : (
                  <View
                    style={[
                      styles.paceBar,
                      { width: `${(pagesPerHour / fastest) * 100}%` },
                    ]}
                  />
                )}
              </View>
            );
          })}
        </View>
      </Section>
    </SettingsPage>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <View>
        <Text style={styles.heading} accessibilityRole="header">
          {title}
        </Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** A chart under what it says in words; without enough reading, the words that say so instead. */
function Card({
  label,
  says,
  hint,
  note,
  children,
}: {
  label: string;
  /** Null without enough reading yet. */
  says: string | null;
  /** What fills it in. */
  hint: string;
  note?: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <View>
        <Text style={styles.label}>{label}</Text>
        <Text style={says === null ? styles.quiet : styles.says}>
          {says ?? NOT_YET}
        </Text>
      </View>
      {says === null ? <Text style={styles.note}>{hint}</Text> : children}
      {says !== null && note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

function Figure({ label, minutes }: { label: string; minutes: number | null }) {
  const styles = useStyles();
  const value = minutes === null ? NOT_YET : formatMinutes(Math.round(minutes));
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.card, styles.figure]}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={minutes === null ? styles.quiet : styles.value}>
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  period: { ...type.subhead, color: colors.faded, textAlign: 'center' },
  section: { gap: spacing.sm },
  heading: { ...type.title3, color: colors.ink },
  row: { flexDirection: 'row', gap: spacing.sm },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.row,
  },
  figure: { flex: 1, gap: spacing.xs },
  label: { ...type.caption, color: colors.faded },
  says: { ...type.headline, color: colors.ink },
  note: { ...type.footnote, color: colors.faded },
  quiet: { ...type.subhead, color: colors.faded },
  value: { ...type.title3, ...tabular, color: colors.ink },
  pace: { gap: spacing.xs },
  paceText: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
  },
  paceName: { ...type.subhead, color: colors.ink },
  paceValue: { ...type.headline, ...tabular, color: colors.ink },
  paceBar: {
    height: spacing.sm,
    borderRadius: spacing.xs,
    backgroundColor: colors.buckram,
  },
}));
