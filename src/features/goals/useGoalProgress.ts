// SPDX-License-Identifier: AGPL-3.0-or-later
/** Where each goal's count is now (F22). A new day, week or year is seen when the screen shows again. */
import { useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContext } from '@react-navigation/native';

import { goalProgress } from '../../domain/goals';
import { localDate } from '../../domain/week';
import { deviceTimeZone } from '../../stores/device';
import { useLibrary } from '../../stores/library';

export function useGoalProgress() {
  const books = useLibrary(state => state.books);
  const reads = useLibrary(state => state.reads);
  const sessions = useLibrary(state => state.sessions);
  const goals = useLibrary(state => state.goals);
  const timeZone = deviceTimeZone();
  const [today, setToday] = useState(() => localDate(Date.now(), timeZone));
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    const look = () => setToday(localDate(Date.now(), deviceTimeZone()));
    const app = AppState.addEventListener('change', look);
    const left = navigation?.addListener('focus', look);
    return () => {
      app.remove();
      left?.();
    };
  }, [navigation]);
  const progress = useMemo(
    () => goalProgress(books, reads, sessions, Date.now(), timeZone),
    // `today` stands for the clock: a new session or a new day counts again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [books, reads, sessions, today, timeZone],
  );
  return { goals, progress, year: Number(today.slice(0, 4)) };
}
