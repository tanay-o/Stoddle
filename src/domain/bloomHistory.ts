// SPDX-License-Identifier: AGPL-3.0-or-later
/** What the Bloom pages list: the ledger's rows worth showing, newest first, and day by day. */
import type { BloomRow } from './bloom';
import { addDays, localDate } from './week';

export interface BloomDay {
  day: string;
  when: 'today' | 'yesterday' | 'earlier';
  rows: BloomRow[];
}

/** Every row that earned or spent something, newest first. */
export function visibleHistory(rows: BloomRow[]): BloomRow[] {
  return rows
    .filter(r => r.amount !== 0)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function historyByDay(
  rows: BloomRow[],
  now: number,
  timeZone: string,
): BloomDay[] {
  const today = localDate(now, timeZone);
  const yesterday = addDays(today, -1);
  const days = new Map<string, BloomRow[]>();
  for (const row of visibleHistory(rows)) {
    const day = days.get(row.day);
    if (day) day.push(row);
    else days.set(row.day, [row]);
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, dayRows]) => ({
      day,
      when:
        day === today ? 'today' : day === yesterday ? 'yesterday' : 'earlier',
      rows: dayRows,
    }));
}
