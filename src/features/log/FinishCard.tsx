// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What shows when you finish a book, in the finish sheet: this read's dates, days, pages, time
 * and rating.
 */
import React from 'react';
import { Text, View } from 'react-native';

import type { FinishSummary } from '../../domain/library';
import { Button } from '../../ui/Button';
import { formatDate, formatMinutes } from '../../ui/format';
import { StarRating } from '../../ui/StarRating';
import { makeStyles, spacing, tabular } from '../../ui/theme';

export function FinishCard({
  title,
  summary,
  onClose,
}: {
  title: string;
  summary: FinishSummary;
  onClose: () => void;
}) {
  const styles = useStyles();
  const facts: [string, string][] = [
    [
      'Read',
      summary.startedOn
        ? `${formatDate(summary.startedOn)} – ${formatDate(summary.finishedOn)}`
        : formatDate(summary.finishedOn),
    ],
    ...(summary.days !== null
      ? [
          ['Days', summary.days === 1 ? '1 day' : `${summary.days} days`] as [
            string,
            string,
          ],
        ]
      : []),
    ['Pages', String(summary.pages)],
    ['Time', formatMinutes(summary.minutes)],
    [
      'Sessions',
      summary.sessions === 1 ? '1 session' : `${summary.sessions} sessions`,
    ],
  ];
  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>Finished</Text>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {summary.rating !== null && (
        <View style={styles.stars}>
          <StarRating value={summary.rating} size={24} />
        </View>
      )}
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        ))}
      </View>
      <Button title="Done" onPress={onClose} />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  card: { gap: spacing.md },
  kicker: { ...type.footnote, color: colors.gilt, textAlign: 'center' },
  title: { ...type.title2, color: colors.ink, textAlign: 'center' },
  stars: { alignItems: 'center' },
  facts: { gap: spacing.sm },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  label: { ...type.subhead, color: colors.faded },
  value: { ...type.subhead, ...tabular, color: colors.ink, flexShrink: 1 },
}));
