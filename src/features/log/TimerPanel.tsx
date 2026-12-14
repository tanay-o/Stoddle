// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reading timer's helpers for the Log reading page (0.14.0). Its buttons moved onto the disc's
 * hub in 1.0.0, and a session waiting shows on the nav dial; what is left here is the clock's tick
 * and the line shown when the timer runs for another book. The timer itself is `useLog`'s, kept in
 * `kv` as before.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useLibrary } from '../../stores/library';
import { useLog } from '../../stores/log';
import { makeStyles, radius, sizes, spacing } from '../../ui/theme';

/** Ticks once a second while `active`, so a running timer redraws. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/**
 * Above the Log reading disc when the timer runs for another book: which one, and a way to stop
 * it and log that book instead (1.0.0). Nothing while the timer is free or on this book.
 */
export function OtherTimerLine({
  bookId,
  onStopOther,
}: {
  bookId: string;
  /** The timer ran for another book: stop it and log that one. */
  onStopOther: (bookId: string, minutes: number) => void;
}) {
  const styles = useStyles();
  const timer = useLog(state => state.timer);
  const otherTitle = useLibrary(
    state => state.books.find(b => b.id === timer?.bookId)?.title,
  );
  if (!timer || timer.bookId === bookId) return null;
  return (
    <View style={styles.line}>
      <Text style={styles.elsewhere} numberOfLines={2}>
        The timer is running for{' '}
        <Text style={styles.serif}>{otherTitle ?? 'another book'}</Text>.
      </Text>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        style={styles.stop}
        onPress={() =>
          onStopOther(timer.bookId, useLog.getState().stopTimer())
        }
      >
        <Text style={styles.stopText}>Stop it and log that book</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors, type, fonts) => ({
  line: {
    alignItems: 'center',
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  elsewhere: { ...type.footnote, color: colors.ink, textAlign: 'center' },
  serif: { fontFamily: fonts.regular },
  stop: { minHeight: sizes.minTap, justifyContent: 'center' },
  stopText: { ...type.subhead, color: colors.buckram },
}));
