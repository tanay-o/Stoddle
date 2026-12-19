// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's saved quotes or notes, in the book view's tabs and under the fields on Log reading.
 * With `onOpen`, a tap opens the session it was saved with; with `onOpenQuote`, a quote of its own.
 */
import React from 'react';

import type { SavedLine } from '../../domain/sessionNotes';
import { Group, Row } from '../../ui/Group';
import { useCapped } from './useCapped';

export function SavedLines({
  lines,
  noun,
  empty,
  header,
  onOpen,
  onOpenQuote,
}: {
  lines: SavedLine[];
  /** What they are, for the arrow: "quotes" or "notes". */
  noun: string;
  /** Said when there are none. */
  empty: string;
  header?: string;
  onOpen?: (sessionId: string) => void;
  onOpenQuote?: (quoteId: string) => void;
}) {
  const opener = ({ sessionId, quoteId }: SavedLine) =>
    sessionId !== undefined && onOpen
      ? () => onOpen(sessionId)
      : quoteId !== undefined && onOpenQuote
      ? () => onOpenQuote(quoteId)
      : undefined;
  const { shown, more } = useCapped(lines, noun);
  return (
    <Group header={header}>
      {lines.length === 0 && <Row title={empty} />}
      {shown.map(line => (
        <Row
          key={line.sessionId ?? line.quoteId}
          title={line.title}
          subtitle={line.detail}
          chevron={!!opener(line)}
          onPress={opener(line)}
        />
      ))}
      {more}
    </Group>
  );
}
