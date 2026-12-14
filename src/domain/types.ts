// SPDX-License-Identifier: AGPL-3.0-or-later
export type DataValue =
  | { kind: 'text'; value: string }
  | { kind: 'int'; value: number }
  | { kind: 'bool'; value: boolean }
  /** A reference to bytes kept outside the doc (2026-12-05: circle covers). */
  | { kind: 'attachment'; hash: string; size: number; mime?: string };

export interface BookMeta {
  title: string;
  author: string;
  isbn?: string;
  totalPages: number; // > 0
  wordsPerPage: number; // default 275, admin-editable
  startDate: string; // YYYY-MM-DD
  targetFinish: string; // YYYY-MM-DD, >= startDate
}

export interface Schedule {
  milestones: { date: string; page: number; label?: string }[];
}

export interface Session {
  id: string; // ulid
  startPage: number;
  endPage: number; // endPage > startPage, both within 0..totalPages
  minutes: number; // 1..1440 (24 hours)
  endedAt: number; // epoch ms, local clock
  source: 'manual' | 'timer';
}

export interface WeekRollup {
  minutes: number;
  pages: number;
  sessions: number;
}

export interface CircleEvent {
  id: string;
  title: string;
  place: string;
  startsAt: number;
  endsAt: number;
  capacity?: number;
  hostAddress: string;
  recurrence?: { everyDays: number; until: string };
  cancelled?: boolean;
}

export type Rsvp = 'going' | 'maybe' | 'no';

export interface ChatEnvelope {
  v: 1;
  text: string;
  page: number;
  chapter?: string;
  quote?: { sender: string; text: string };
  /** 0.9.2: the circle book whose chat it is. Older phones ignore it and show it in the circle chat. */
  book?: string;
  /** 0.9.2: the sender marked it a spoiler. Older phones ignore it and guard it by page only. */
  spoiler?: true;
}
