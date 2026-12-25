// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your goals on Me (F22): one slim card under the calendar. A tap opens the questions. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { goalLabel } from '../../domain/goalQuestions';
import { GOAL_KINDS, hasGoals, shortYear } from '../../domain/goals';
import { useGoalsPage } from '../../stores/goalsPage';
import { makeStyles, radius, spacing } from '../../ui/theme';
import { GoalRing } from './GoalRing';
import { useGoalProgress } from './useGoalProgress';

export function GoalsCard() {
  const styles = useStyles();
  const { goals, progress, year } = useGoalProgress();
  const set = GOAL_KINDS.filter(kind => goals[kind] !== null);
  return (
    <Pressable
      testID="me-goals"
      accessibilityRole="button"
      accessibilityLabel={
        hasGoals(goals)
          ? `Reading goals. ${set
              .map(
                kind =>
                  `${goalLabel(kind, year)}: ${progress[kind]} of ${
                    goals[kind]
                  }`,
              )
              .join('. ')}`
          : 'Set a reading goal'
      }
      accessibilityHint={hasGoals(goals) ? 'Changes your goals.' : undefined}
      onPress={() => useGoalsPage.getState().show()}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Text style={styles.year} allowFontScaling={false}>
        {shortYear(year)}
      </Text>
      {set.length === 0 ? (
        <Text style={styles.link}>Set a reading goal</Text>
      ) : (
        <View style={styles.rings}>
          {set.map(kind => (
            <GoalRing
              key={kind}
              kind={kind}
              value={progress[kind]}
              goal={goals[kind]!}
            />
          ))}
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.row,
    paddingVertical: spacing.row,
    paddingLeft: spacing.md,
    paddingRight: spacing.row,
    borderRadius: radius.md,
    backgroundColor: colors.leaf,
  },
  pressed: { backgroundColor: colors.pressed },
  year: { ...type.yearCard, color: colors.buckram },
  link: { ...type.subhead, color: colors.buckram, flexShrink: 1 },
  rings: { flexDirection: 'row', gap: spacing.xs },
}));
