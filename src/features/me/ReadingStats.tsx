// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reading stats (1.1, F15), opened in place under Me's calendar: this year and overall, then what
 * the last 12 weeks say about how you read. Rhythm is the days and hours you read; Depth is how long you sit and how fast you
 * go in short, medium and long sittings. Worked out on this phone; nothing is shared.
 */
import React, { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';

import {
  STATS_WEEKS,
  busiestHours,
  depth,
  rhythmDays,
  rhythmHours,
} from '../../domain/readingStats';
import type { MeStats } from '../../domain/meStats';
import type { SittingLength } from '../../domain/readingStats';
import { useLibrary } from '../../stores/library';
import { deviceTimeZone } from '../../stores/stats';
import { BarChart } from '../../ui/BarChart';
import { formatHour, formatMinutes } from '../../ui/format';
import { StarRating } from '../../ui/StarRating';
import { makeStyles, radius, spacing, tabular } from '../../ui/theme';

const NOT_YET = 'Not enough yet';
const TIMED = 'From sessions you timed.';
const PERIOD = `The last ${STATS_WEEKS} weeks`;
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

/** From this text size the two sitting tiles stack, so their words don't break. */
const STACK_FROM = 1.6;

/** Whether `hour` lies from `from` up to `to`, over midnight too. */
const within = (hour: number, { from, to }: { from: number; to: number }) =>
  from < to ? hour >= from && hour < to : hour >= from || hour < to;

export function ReadingStats({ stats }: { stats: MeStats }) {
  const styles = useStyles();
  const stacked = useWindowDimensions().fontScale >= STACK_FROM;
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
    <View style={styles.all}>
      <Section title="This year and overall">
        <View style={stacked ? styles.stack : styles.tiles}>
          <Tile
            label="Pages this year"
            value={stats.pagesThisYear.toLocaleString()}
            wide={stacked}
          />
          <Tile
            label="Busiest month"
            value={stats.busiestMonth ?? '—'}
            wide={stacked}
          />
          <Tile
            label="Average rating, all time"
            value={stats.avgRating === null ? '—' : stats.avgRating.toFixed(1)}
            spoken={
              stats.avgRating === null
                ? 'None yet'
                : `${stats.avgRating.toFixed(1)} stars`
            }
            wide={stacked}
          >
            {stats.avgRating === null ? null : (
              <StarRating
                value={Math.round(stats.avgRating * 2) / 2}
                size={14}
              />
            )}
          </Tile>
          <Tile
            label="Reviews written, all time"
            value={String(stats.reviews)}
            wide={stacked}
          />
        </View>
      </Section>

      <Section title="Rhythm" note={PERIOD}>
        <Card
          label="Days"
          says={
            days.busiest === null
              ? null
              : `You read most on ${WEEKDAYS[days.busiest]}s`
          }
          hint="Comes after you read on three days."
        >
          <BarChart
            firm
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
          hint="Comes after three sessions with the timer."
        >
          <BarChart
            slim
            firm
            summary={`Minutes read by hour: ${hours.minutes
              .map((minutes, hour) => ({ minutes, hour }))
              .filter(({ minutes }) => minutes > 0)
              .map(
                ({ minutes, hour }) =>
                  `${formatHour(hour)} ${
                    minutes === 1 ? '1 minute' : `${minutes} minutes`
                  }`,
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

      <Section title="Depth" note={`${PERIOD}, from sessions you timed`}>
        <View style={stacked ? styles.stack : styles.row}>
          <Figure
            label="Usual session"
            minutes={sitting.usual}
            wide={stacked}
          />
          <Figure
            label="Longest session"
            minutes={sitting.longest}
            wide={stacked}
          />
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
                accessibilityLabel={`${name} sessions, ${range}: ${
                  pages === null ? NOT_YET : `${pages} pages an hour`
                }`}
                style={styles.pace}
              >
                <View style={styles.paceText}>
                  <Text style={styles.paceName}>
                    {name}
                    <Text style={styles.quiet}>{`  ${range}`}</Text>
                  </Text>
                  <Text
                    style={pages === null ? styles.quiet : styles.paceValue}
                  >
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
    </View>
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

function Tile({
  label,
  value,
  spoken = value,
  wide,
  children,
}: {
  label: string;
  value: string;
  spoken?: string;
  /** On a row of its own. */
  wide: boolean;
  children?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${spoken}`}
      style={[styles.card, styles.figure, !wide && styles.tile]}
    >
      <Text style={styles.label}>{label}</Text>
      <View style={styles.tileValue}>
        <Text style={styles.value}>{value}</Text>
        {children}
      </View>
    </View>
  );
}

function Figure({
  label,
  minutes,
  wide,
}: {
  label: string;
  minutes: number | null;
  /** On a row of its own. */
  wide: boolean;
}) {
  const styles = useStyles();
  const value = minutes === null ? NOT_YET : formatMinutes(Math.round(minutes));
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.card, styles.figure, !wide && styles.half]}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={minutes === null ? styles.quiet : styles.value}>
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  all: { gap: spacing.lg, paddingHorizontal: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: '45%' },
  tileValue: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  section: { gap: spacing.sm },
  heading: { ...type.headline, color: colors.ink },
  row: { flexDirection: 'row', gap: spacing.sm },
  stack: { gap: spacing.sm },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.row,
  },
  figure: { gap: spacing.xs },
  half: { flex: 1 },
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
