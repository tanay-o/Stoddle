// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A Log reading page left open (1.0.0): what it holds, kept so a session waiting behind the dial
 * survives the app being closed. The timer is kept on its own (`readingTimer`).
 */

/** The Log reading page's tabs. */
export type LogTab = 'words' | 'quotes' | 'notes';

const TABS: readonly LogTab[] = ['words', 'quotes', 'notes'];

/**
 * What you said when logging a book on Finished (1.1): you are reading it again, or it stays on
 * Finished and only the session is kept.
 */
export type FinishedAnswer = 'reread' | 'keep';

export interface LogDraft {
  v: 1;
  bookId: string;
  startPage: number;
  endPage: number;
  minutes: number;
  quote: string;
  quotePage: string;
  thought: string;
  tab: LogTab;
  /** Only for a book that was on Finished. */
  finished?: FinishedAnswer;
}

const NUMBERS = ['startPage', 'endPage', 'minutes'] as const;
const TEXTS = ['bookId', 'quote', 'quotePage', 'thought'] as const;

/** The draft saved as `raw`, or null when there is none or it can't be read. */
export function parseDraft(raw: string | null): LogDraft | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const draft = value as Record<string, unknown>;
  if (draft.v !== 1) return null;
  if (!NUMBERS.every(key => Number.isFinite(draft[key]))) return null;
  if (!TEXTS.every(key => typeof draft[key] === 'string')) return null;
  if (!TABS.includes(draft.tab as LogTab)) return null;
  return {
    v: 1,
    bookId: draft.bookId as string,
    startPage: draft.startPage as number,
    endPage: draft.endPage as number,
    minutes: draft.minutes as number,
    quote: draft.quote as string,
    quotePage: draft.quotePage as string,
    thought: draft.thought as string,
    tab: draft.tab as LogTab,
    ...(draft.finished === 'reread' || draft.finished === 'keep'
      ? { finished: draft.finished }
      : {}),
  };
}
