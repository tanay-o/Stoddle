// SPDX-License-Identifier: AGPL-3.0-or-later
/** One row of the ledger: "+10 Started Middlemarch", with how long ago under it. */
import React from 'react';

import type { BloomRow } from '../../../domain/bloom';
import { timeAgo } from '../../../ui/format';
import { BloomLine } from './BloomBubble';
import { wording } from './words';
import type { Words } from './words';

export function HistoryLine({
  row,
  words,
  now,
}: {
  row: BloomRow;
  words: Words;
  now: number;
}) {
  const sign = row.amount > 0 ? '+' : '−';
  return (
    <BloomLine
      testID="history-row"
      title={`${sign}${Math.abs(row.amount)} ${wording(row, words)}`}
      subtitle={timeAgo(row.createdAt, now)}
    />
  );
}
