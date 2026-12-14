// SPDX-License-Identifier: AGPL-3.0-or-later
/** A thread's time line, centred over a message after a pause, as in Messages: "Today 09:05". */
import React from 'react';
import { Text } from 'react-native';

import { threadTime } from '../../domain/thread';
import { deviceTimeZone } from '../../stores/stats';
import { makeStyles, spacing } from '../../ui/theme';

export function TimeLine({ at }: { at: number }) {
  const styles = useStyles();
  return (
    <Text style={styles.line} accessibilityRole="header">
      {threadTime(at, Date.now(), deviceTimeZone())}
    </Text>
  );
}

const useStyles = makeStyles((colors, type) => ({
  line: {
    ...type.caption,
    color: colors.faded,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
}));
