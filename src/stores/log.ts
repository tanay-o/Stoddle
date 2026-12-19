// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Logging reading: the timer and sessions, always for one book in the library. A book linked to a
 * circle's book also writes each session to that circle (see `stores/library.ts`).
 */
import { AppState } from 'react-native';
import { ulid } from 'ulid';
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { putPageSet } from '../data/library';
import { MAIN_BOOK } from '../domain/circleBooks';
import {
  elapsedMs as timerElapsedMs,
  hideTimer,
  leaveApp,
  restoreAfterKill,
  returnToApp,
  showTimer,
} from '../domain/readingTimer';
import type { ReadingTimer } from '../domain/readingTimer';
import type { SessionNotes } from '../domain/sessionNotes';
import type { Session } from '../domain/types';
import { validateSession } from '../domain/validate';
import type { SessionError } from '../domain/validate';
import { takeLaunchedAway } from '../native/dictionary';
import { lockedSinceLeaving } from '../native/phoneLock';
import { deleteSession, saveSession, useLibrary } from './library';
import { services } from './services';

export const KV_TIMER = 'reading_timer';
/** How often a running timer on screen notes that it is still there. */
const SEEN_MS = 15_000;

export { timerElapsedMs };
export type { ReadingTimer };

export interface LogInput {
  startPage: number;
  endPage: number;
  minutes: number;
  source: Session['source'];
  /** What the timer measured, when it was used: timed Bloom is paid on it. */
  timedMinutes?: number;
  /** Kept on this phone only. */
  notes?: SessionNotes;
  /** It ends before the page you were on, and you go on from where it ends (1.1). */
  movePage?: boolean;
}

/** Thrown when a session breaks the spec's rules; the sheet shows the reasons. */
export class SessionInvalidError extends Error {
  constructor(readonly errors: SessionError[]) {
    super(errors.join(', '));
    this.name = 'SessionInvalidError';
  }
}

/** Thrown when the book is no longer in the library. */
export class BookMissingError extends Error {
  constructor() {
    super('That book is no longer in your library');
    this.name = 'BookMissingError';
  }
}

/** A 0.8 timer ran for a circle; it moves to that circle's book once the library has it. */
interface LegacyTimer {
  circleId: string;
  runningSince: number | null;
  accumulatedMs: number;
}

interface LogState {
  timer: ReadingTimer | null;
  restoreTimer(): Promise<void>;
  startTimer(bookId: string): void;
  pauseTimer(): void;
  resumeTimer(): void;
  /** The Log reading screen went out of view, or came back. */
  hidden(): void;
  shown(): void;
  /** Ends the timer and gives the minutes read, at least 1. */
  stopTimer(): number;
  /** `endedAt` defaults to now; only the demo circles back-date a session. Gives the saved session. */
  log(bookId: string, input: LogInput, endedAt?: number): Promise<Session>;
  /** Notes left out keep the ones the session has. */
  edit(bookId: string, session: Session, notes?: SessionNotes): Promise<void>;
  remove(bookId: string, sessionId: string): Promise<void>;
}

export function timerMinutes(
  timer: Pick<ReadingTimer, 'runningSince' | 'accumulatedMs'>,
  now: number,
): number {
  return Math.max(1, Math.round(timerElapsedMs(timer, now) / 60_000));
}

function totalPagesOf(bookId: string): number {
  const book = useLibrary.getState().books.find(b => b.id === bookId);
  if (!book) throw new BookMissingError();
  return book.totalPages;
}

function check(input: Omit<LogInput, 'source'>, bookId: string): void {
  const result = validateSession(input, totalPagesOf(bookId));
  if (!result.ok) throw new SessionInvalidError(result.errors);
}

function persistTimer(timer: ReadingTimer | LegacyTimer | null): void {
  new Promise<Awaited<ReturnType<typeof services>['db']>>(resolve =>
    resolve(services().db),
  )
    .then(db => kvSet(db, KV_TIMER, JSON.stringify(timer)))
    .catch(error => console.warn('[log]', error));
}

let legacy: LegacyTimer | null = null;

/** Moves a 0.8 timer to the library book linked to its circle's book, once there is one. */
function adoptLegacyTimer(): void {
  if (!legacy) return;
  const circleId = legacy.circleId;
  const link = useLibrary
    .getState()
    .links.find(l => l.circleId === circleId && l.circleBookId === MAIN_BOOK);
  if (!link) return;
  const timer: ReadingTimer = {
    bookId: link.bookId,
    runningSince: legacy.runningSince,
    accumulatedMs: legacy.accumulatedMs,
  };
  legacy = null;
  useLog.setState({ timer });
  persistTimer(timer);
}

/** Applies a rule to the timer, keeping it when it changed. */
function update(rule: (timer: ReadingTimer) => ReadingTimer): void {
  const { timer } = useLog.getState();
  if (!timer) return;
  const next = rule(timer);
  if (next === timer) return;
  useLog.setState({ timer: next });
  persistTimer(next);
}

/** Background and back: the gap counts if the phone locked or the app opened the other app. */
export function watchAway(): () => void {
  const subscription = AppState.addEventListener('change', state => {
    if (state === 'background') {
      const launched = takeLaunchedAway();
      update(timer => leaveApp(timer, Date.now(), launched));
    } else if (state === 'active') {
      takeLaunchedAway();
      if (useLog.getState().timer?.awaySince === undefined) return;
      lockedSinceLeaving()
        .then(locked =>
          update(timer => returnToApp(timer, Date.now(), locked)),
        )
        .catch(error => console.warn('[log]', error));
    }
  });
  const seen = setInterval(() => {
    if (AppState.currentState !== 'active') return;
    update(timer =>
      timer.runningSince === null || timer.awaySince !== undefined
        ? timer
        : { ...timer, seenAt: Date.now() },
    );
  }, SEEN_MS);
  return () => {
    subscription.remove();
    clearInterval(seen);
  };
}

export const useLog = create<LogState>()((set, get) => ({
  timer: null,

  async restoreTimer() {
    const raw = await kvGet(await services().db, KV_TIMER);
    const saved = raw
      ? (JSON.parse(raw) as Partial<ReadingTimer & LegacyTimer> | null)
      : null;
    if (saved && typeof saved.bookId === 'string') {
      const found = saved as ReadingTimer;
      const locked =
        found.awaySince !== undefined && (await lockedSinceLeaving());
      const timer = restoreAfterKill(found, Date.now(), locked);
      set({ timer });
      if (timer !== found) persistTimer(timer);
    } else if (saved && typeof saved.circleId === 'string') {
      legacy = saved as LegacyTimer;
      adoptLegacyTimer();
    } else set({ timer: null });
  },

  startTimer(bookId) {
    legacy = null;
    const timer = { bookId, runningSince: Date.now(), accumulatedMs: 0 };
    set({ timer });
    persistTimer(timer);
  },

  pauseTimer() {
    const { timer } = get();
    if (!timer || timer.runningSince === null) return;
    const paused = {
      bookId: timer.bookId,
      runningSince: null,
      accumulatedMs: timerElapsedMs(timer, Date.now()),
    };
    set({ timer: paused });
    persistTimer(paused);
  },

  resumeTimer() {
    const { timer } = get();
    if (!timer || timer.runningSince !== null) return;
    const now = Date.now();
    const running = {
      bookId: timer.bookId,
      accumulatedMs: timer.accumulatedMs,
      runningSince: now,
    };
    set({ timer: running });
    persistTimer(running);
  },

  hidden() {
    update(timer => hideTimer(timer, Date.now()));
  },

  shown() {
    update(timer => showTimer(timer, Date.now()));
  },

  stopTimer() {
    const { timer } = get();
    const minutes = timer ? timerMinutes(timer, Date.now()) : 1;
    set({ timer: null });
    persistTimer(null);
    return minutes;
  },

  async log(bookId, input, endedAt = Date.now()) {
    check(input, bookId);
    const { notes, timedMinutes: timed, movePage, ...fields } = input;
    const session: Session = {
      id: ulid(endedAt, Math.random),
      ...fields,
      endedAt,
    };
    // The page first: a save that fails after it can be tried again without logging twice. The
    // session's save then refreshes the library and the circles with both.
    if (movePage)
      await putPageSet(await services().db, bookId, session.endPage, endedAt);
    // Minutes raised by hand earn nothing more than the timer measured.
    await saveSession(
      bookId,
      session,
      notes,
      timed === undefined ? 0 : Math.min(timed, fields.minutes),
    );
    return session;
  },

  async edit(bookId, session, notes) {
    check(session, bookId);
    const { id, startPage, endPage, minutes, endedAt, source } = session;
    await saveSession(
      bookId,
      { id, startPage, endPage, minutes, endedAt, source },
      notes,
    );
  },

  async remove(bookId, sessionId) {
    await deleteSession(bookId, sessionId);
  },
}));

/** Two copies of a book became one (1.1): a timer on the one that went runs on for the other. */
export function moveTimer(from: string, to: string): void {
  update(timer => (timer.bookId === from ? { ...timer, bookId: to } : timer));
}

/** Follows the library, so a 0.8 timer finds its book once the import has run. */
export function attachLog(): void {
  useLibrary.subscribe((state, previous) => {
    if (state.links !== previous.links) adoptLegacyTimer();
    // A deleted book takes its timer with it.
    const { timer } = useLog.getState();
    if (
      timer &&
      state.loaded &&
      state.books !== previous.books &&
      !state.books.some(b => b.id === timer.bookId)
    ) {
      useLog.setState({ timer: null });
      persistTimer(null);
    }
  });
}
