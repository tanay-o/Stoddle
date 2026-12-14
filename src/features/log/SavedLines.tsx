// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's saved quotes or notes, in the book view's tabs and under the fields on Log reading.
 * With `onOpen`, a tap opens the session it was saved with.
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
}: {
  lines: SavedLine[];
  /** What they are, for the arrow: "quotes" or "notes". */
  noun: string;
  /** Said when there are none. */
  empty: string;
  header?: string;
  onOpen?: (sessionId: string) => void;
}) {
  const { shown, more } = useCapped(lines, noun);
  return (
    <Group header={header}>
      {lines.length === 0 && <Row title={empty} />}
      {shown.map(line => (
        <Row
          key={line.sessionId}
          title={line.title}
          subtitle={line.detail}
          chevron={!!onOpen}
          onPress={onOpen ? () => onOpen(line.sessionId) : undefined}
        />
      ))}
      {more}
    </Group>
  );
}
