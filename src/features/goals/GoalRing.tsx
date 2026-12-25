// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One goal on Me (F22): "3 of 7" inside a ring of small steps, each lit as it is earned
 * (`ringSteps`). Reached, the whole ring turns gilt.
 */
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { GOAL_SHORT } from '../../domain/goalQuestions';
import { ringSteps } from '../../domain/goals';
import type { GoalKind } from '../../domain/goals';
import { makeStyles, spacing, useColors } from '../../ui/theme';

const SIZE = 56;
const LINE = 5;
const R = (SIZE - LINE) / 2 - 1;
/** Room each side of a step, in degrees: its round ends take some of it. */
const ROOM = 9.5;

const point = (degrees: number) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return `${(SIZE / 2 + R * Math.cos(a)).toFixed(2)} ${(
    SIZE / 2 +
    R * Math.sin(a)
  ).toFixed(2)}`;
};

export function GoalRing({
  kind,
  value,
  goal,
}: {
  kind: GoalKind;
  value: number;
  goal: number;
}) {
  const colors = useColors();
  const styles = useStyles();
  const { steps, lit } = ringSteps(kind, value, goal);
  const on = value >= goal ? colors.gilt : colors.buckram;
  return (
    <View style={styles.goal}>
      <View style={styles.ring}>
        <Svg
          width={SIZE}
          height={SIZE}
          fill="none"
          strokeWidth={LINE}
          strokeLinecap="round"
          testID={`goal-ring-${kind}`}
        >
          {steps === 1 ? (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={lit ? on : colors.rule}
            />
          ) : (
            Array.from({ length: steps }, (_, i) => {
              const each = 360 / steps;
              return (
                <Path
                  key={i}
                  d={`M${point(i * each + ROOM)}A${R} ${R} 0 ${
                    each - 2 * ROOM > 180 ? 1 : 0
                  } 1 ${point((i + 1) * each - ROOM)}`}
                  stroke={i < lit ? on : colors.rule}
                />
              );
            })
          )}
        </Svg>
        <View style={styles.words}>
          <Text
            style={styles.value}
            maxFontSizeMultiplier={1}
            numberOfLines={1}
          >
            {value}
          </Text>
          <Text style={styles.of} maxFontSizeMultiplier={1} numberOfLines={1}>
            {`of ${goal}`}
          </Text>
        </View>
      </View>
      <Text style={styles.label} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {GOAL_SHORT[kind]}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  goal: { alignItems: 'center', gap: spacing.xs },
  ring: { width: SIZE, height: SIZE },
  words: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: LINE,
    right: LINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { ...type.headline, lineHeight: 18, color: colors.ink },
  of: { ...type.caption, fontSize: 11, lineHeight: 13, color: colors.faded },
  label: { ...type.caption, color: colors.faded },
}));
