// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Long work off screen (user's decisions 2026-12-16): cover downloads and an import's book
 * details. On Android a progress notification ("Getting covers", "4 of 40") keeps the app running
 * while the work goes on, and comes down the moment it ends: it is never left behind. It shows
 * only for work of `PROGRESS_FROM` books or more, and only starts while the app is on screen
 * (Android won't start it from the background). iOS has no such thing: the work waits while the
 * app is off screen and goes on when it comes back.
 */
import { AppState } from 'react-native';

import { services } from './services';

/** Work this short finishes in seconds: no notification for it. */
export const PROGRESS_FROM = 3;

export type WorkKind = 'covers' | 'details';

const TITLES: Record<WorkKind, string> = {
  covers: 'Getting covers',
  details: 'Getting book details',
};

/** Resolves at once unless the app is in the background, else once it comes back. */
export function untilActive(): Promise<void> {
  // Read with care: a test's torn-down React Native has no AppState.
  if (AppState?.currentState !== 'background') return Promise.resolve();
  return new Promise(resolve => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'background') return;
      listener.remove();
      resolve();
    });
  });
}

let away = 0;
let watching = false;

/**
 * How many times the app has gone to the background: a lookup that failed while this changed
 * may only have failed because iOS stopped the app, so it is asked again rather than marked.
 */
export function timesAway(): number {
  if (!watching) {
    watching = true;
    AppState.addEventListener('change', state => {
      if (state === 'background') away++;
    });
  }
  return away;
}

interface Shown {
  done: number;
  total: number;
}

/** The work on the notification now; the newest step is what it shows. */
const shown = new Map<WorkKind, Shown>();
let lastShown: WorkKind | null = null;

function show(kind: WorkKind): void {
  const { notifier } = services();
  const step = shown.get(kind);
  if (!notifier || !step) return;
  lastShown = kind;
  notifier
    .progress({
      title: TITLES[kind],
      body: `${Math.min(step.done + 1, step.total)} of ${step.total}`,
      done: step.done,
      total: step.total,
    })
    .catch(error => console.warn('[progress]', error));
}

export interface WorkProgress {
  /** Whether the notification holds the app open, so the work needn't wait off screen. */
  held(): boolean;
  /** `done` of `total` books are through. Starts the notification when it should. */
  step(done: number, total: number): void;
  /** The work ended, however it ended: the notification comes down if nothing else shows. */
  end(): void;
}

/** Tracks one piece of long work on the progress notification. */
export function trackProgress(kind: WorkKind): WorkProgress {
  let mine = false;
  return {
    held: () => shown.size > 0,
    step(done, total) {
      const { notifier } = services();
      if (!notifier?.holdsInBackground) return;
      if (!mine) {
        if (total - done < PROGRESS_FROM) return;
        if (AppState.currentState !== 'active') return;
        mine = true;
      }
      const now = shown.get(kind);
      if (lastShown === kind && now?.done === done && now.total === total)
        return;
      shown.set(kind, { done, total });
      show(kind);
    },
    end() {
      if (!mine) return;
      mine = false;
      shown.delete(kind);
      const next = shown.keys().next();
      if (!next.done) {
        show(next.value);
        return;
      }
      lastShown = null;
      services()
        .notifier?.progress(null)
        .catch(error => console.warn('[progress]', error));
    },
  };
}

/** Tests only: what the notification shows now. */
export function progressShowing(): WorkKind | null {
  return lastShown;
}
