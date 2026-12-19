// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Log reading page's draft (1.0.0), kept in `kv` so a session waiting behind the dial survives
 * the app being closed. The page saves it as it changes (half a second after the last change, and
 * at once when the app goes to the background) and clears it on Done or Cancel. At launch, a draft
 * reopens its page out of view, so the dial shows the session waiting.
 */
import { AppState } from 'react-native';
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { parseDraft } from '../domain/logDraft';
import type { LogDraft } from '../domain/logDraft';
import { useLibrary } from './library';
import { useLogPage } from './logPage';
import { services } from './services';

export const KV_LOG_DRAFT = 'log_draft';

const SAVE_AFTER_MS = 500;

interface LogDraftState {
  /** Saves the draft half a second after the last call. */
  save(draft: LogDraft): void;
  /** Writes a waiting save now. */
  flush(): Promise<void>;
  /** Forgets the draft, and any save still waiting. */
  clear(): Promise<void>;
  /** At launch: reopens a saved draft's page, out of view. */
  restoreDraft(): Promise<void>;
}

let pending: LogDraft | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

async function write(draft: LogDraft | null): Promise<void> {
  await kvSet(await services().db, KV_LOG_DRAFT, JSON.stringify(draft));
}

function cancelWaiting(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

/** Resolves once the library has loaded, so the draft's book can be found. */
function libraryLoaded(): Promise<void> {
  if (useLibrary.getState().loaded) return Promise.resolve();
  return new Promise(resolve => {
    const stop = useLibrary.subscribe(state => {
      if (!state.loaded) return;
      stop();
      resolve();
    });
  });
}

export const useLogDraft = create<LogDraftState>()(() => ({
  save(draft) {
    pending = draft;
    cancelWaiting();
    timer = setTimeout(() => {
      useLogDraft
        .getState()
        .flush()
        .catch(error => console.warn('[logDraft]', error));
    }, SAVE_AFTER_MS);
  },

  async flush() {
    cancelWaiting();
    const draft = pending;
    pending = null;
    if (draft) await write(draft);
  },

  async clear() {
    cancelWaiting();
    pending = null;
    await write(null);
  },

  async restoreDraft() {
    const draft = parseDraft(await kvGet(await services().db, KV_LOG_DRAFT));
    if (!draft) return;
    await libraryLoaded();
    if (!useLibrary.getState().books.some(b => b.id === draft.bookId)) {
      await write(null);
      return;
    }
    const page = useLogPage.getState();
    page.show({
      bookId: draft.bookId,
      as: {
        mode: 'new',
        ...(draft.finished ? { finished: draft.finished } : {}),
      },
      from: null,
      draft,
    });
    page.minimize();
  },
}));

/** Writes a waiting draft when the app goes to the background. */
export function attachLogDraft(): () => void {
  const subscription = AppState.addEventListener('change', state => {
    if (state !== 'background') return;
    useLogDraft
      .getState()
      .flush()
      .catch(error => console.warn('[logDraft]', error));
  });
  return () => subscription.remove();
}
