// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';

import { BarChart } from './BarChart';

/** The last 8 ISO weeks of minutes as bars, oldest first; the current week is highlighted. */
export function WeeklyChart({
  bars,
}: {
  bars: { week: string; minutes: number }[];
}) {
  const summary = bars
    .map(b => `${b.week.slice(-3)} ${b.minutes} minutes`)
    .join(', ');
  return (
    <BarChart
      summary={`Minutes read per week: ${summary}`}
      bars={bars.map((bar, index) => ({
        key: bar.week,
        minutes: bar.minutes,
        label: bar.week.slice(-3),
        strong: index === bars.length - 1,
      }))}
    />
  );
}
