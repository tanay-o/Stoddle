// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Books on the shelf twice (1.1): Shelf offers to merge them, one double at a time, and only the
 * reader merges them. Keep Both is remembered on this phone, so a pair kept is never offered again.
 */
import { create } from 'zustand';

import { listBloom } from '../data/bloom';
import { kvGet, kvSet } from '../data/kv';
import {
  listBooks,
  listLinks,
  listReads,
  listSessions,
  mergeBooks,
} from '../data/library';
import { listLoans } from '../data/loans';
import { doubledBooks, pairKey } from '../domain/circleBooks';
import { isOpen } from '../domain/loans';
import type { Loan } from '../domain/loans';
import { planMerge } from '../domain/mergeBooks';
import { useBloom } from './bloom';
import { deviceTimeZone } from './device';
import { syncBook, useLibrary } from './library';
import { useLists } from './lists';
import { useLoans } from './loans';
import { moveTimer } from './log';
import { moveDraft } from './logDraft';
import { services } from './services';
import { useWords } from './words';

/** The pairs the reader kept, as a JSON list of `pairKey`s. */
export const KV_DOUBLES_KEPT = 'shelf.doubles_kept';

interface DoublesState {
  /** Null until read, so nothing is offered that was already answered. */
  kept: ReadonlySet<string> | null;
  load(): Promise<void>;
  keepBoth(a: string, b: string): Promise<void>;
  /**
   * Merges two copies; `answersFrom` is the one whose rating and review the reader kept. Returns
   * the id of the copy that stays.
   */
  merge(a: string, b: string, answersFrom?: string): Promise<string>;
}

export const onLoanIds = (loans: Loan[]): Set<string> =>
  new Set(loans.filter(isOpen).map(loan => loan.bookId));

async function readKept(): Promise<Set<string>> {
  const raw = await kvGet(await services().db, KV_DOUBLES_KEPT);
  try {
    const saved: unknown = JSON.parse(raw ?? '[]');
    return new Set(
      Array.isArray(saved)
        ? saved.filter((key): key is string => typeof key === 'string')
        : [],
    );
  } catch {
    return new Set();
  }
}

export const useDoubles = create<DoublesState>()(set => ({
  kept: null,

  async load() {
    set({ kept: await readKept() });
  },

  async keepBoth(a, b) {
    const kept = (await readKept()).add(pairKey(a, b));
    await kvSet(
      await services().db,
      KV_DOUBLES_KEPT,
      JSON.stringify([...kept]),
    );
    set({ kept });
  },

  async merge(a, b, answersFrom) {
    // In Bloom's write queue, and planned there from what is stored now: an earning can't land in
    // the middle, and nothing logged since the sheet opened is missed.
    const { keepId, dropId } = await useBloom.getState().spend(async db => {
      const [books, sessions, reads, links, loans, ledger] = await Promise.all([
        listBooks(db),
        listSessions(db),
        listReads(db),
        listLinks(db),
        listLoans(db),
        listBloom(db),
      ]);
      const onLoan = onLoanIds(loans);
      const [pair] = doubledBooks(
        books.filter(book => book.id === a || book.id === b),
        { links, onLoan, kept: new Set() },
      );
      if (!pair) throw new Error('These two copies can’t be merged');
      const now = Date.now();
      const plan = planMerge(
        ...pair,
        { sessions, reads, onLoan, ledger },
        now,
        deviceTimeZone(),
        answersFrom,
      );
      await mergeBooks(db, plan, now);
      return plan;
    });
    // Before the library refreshes: a timer or a draft whose book is gone is let go.
    moveTimer(dropId, keepId);
    await moveDraft(dropId, keepId);
    const library = useLibrary.getState();
    if (library.selectedId === dropId) library.select(keepId);
    await library.refresh();
    await Promise.all([
      useLists.getState().refresh(),
      useLoans.getState().load(),
      useWords.getState().load(),
    ]);
    await syncBook(keepId).catch(error =>
      console.warn('[library] circle not synced', error),
    );
    return keepId;
  },
}));
