// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's sessions, newest first: on Log inside View more, and at the foot of the book view
 * (1.1). A tap opens the session to change or delete it.
 */
import React from 'react';

import { notesLine } from '../../domain/sessionNotes';
import type { SessionNotes } from '../../domain/sessionNotes';
import type { Session } from '../../domain/types';
import { formatDateTime } from '../../ui/format';
import { Group, Row } from '../../ui/Group';

export type NotedSession = Session & { notes: SessionNotes };

/** "28 minutes, with the timer": one plain line instead of a dotted string. */
function sessionLine(session: Session): string {
  const minutes =
    session.minutes === 1 ? '1 minute' : `${session.minutes} minutes`;
  return session.source === 'timer' ? `${minutes}, with the timer` : minutes;
}

export function SessionHistory<T extends NotedSession>({
  sessions,
  error = null,
  onOpen,
}: {
  /** Newest first. */
  sessions: T[];
  error?: string | null;
  onOpen: (session: T) => void;
}) {
  return (
    <Group
      header="History"
      footer={
        error ??
        (sessions.length === 0
          ? 'Sessions you log appear here. Tap one to change or delete it.'
          : null)
      }
      footerTone={error ? 'danger' : 'muted'}
    >
      {sessions.map(session => (
        <Row
          key={session.id}
          title={`Pages ${session.startPage}–${session.endPage}`}
          subtitle={[
            notesLine(session.notes),
            sessionLine(session),
            formatDateTime(session.endedAt),
          ]}
          chevron
          onPress={() => onOpen(session)}
        />
      ))}
    </Group>
  );
}
