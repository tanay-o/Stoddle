// SPDX-License-Identifier: AGPL-3.0-or-later
export interface LeaderboardEntry {
  address: string;
  name: string;
  value: number;
}

export interface RankedEntry extends LeaderboardEntry {
  rank: number;
}

/** Sorts by value descending, then address ascending. Equal values share a rank (1, 2, 2, 4). */
export function rankLeaderboard(entries: LeaderboardEntry[]): RankedEntry[] {
  const sorted = [...entries].sort((a, b) => {
    if (a.value !== b.value) return b.value - a.value;
    return a.address < b.address ? -1 : a.address > b.address ? 1 : 0;
  });
  const ranked: RankedEntry[] = [];
  sorted.forEach((entry, index) => {
    const previous = ranked[index - 1];
    const rank = previous && previous.value === entry.value ? previous.rank : index + 1;
    ranked.push({ ...entry, rank });
  });
  return ranked;
}
