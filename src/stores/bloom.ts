// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Bloom on this phone: the ledger, the balance and the note that shows what was just earned.
 * Bloom is never sent over the mesh. Every write goes through one queue, so two earnings at once
 * can't both read the same ledger and pass the daily cap, and the move from 1.0.0's unlock tokens
 * always comes before any Bloom is paid.
 */
import { AppState } from 'react-native';
import { create } from 'zustand';

import { addBloom, listBloom } from '../data/bloom';
import { kvGet, kvSet } from '../data/kv';
import { listTokens } from '../data/unlocks';
import {
  balance,
  convertTokens,
  demoRow,
  onceBackPay,
  reasonKey,
  rewardFor,
} from '../domain/bloom';
import type { BloomAction, BloomRow } from '../domain/bloom';
import { localDate } from '../domain/week';
import type { Db } from '../data/schema';
import { deviceTimeZone } from './device';
import { services } from './services';

/** Set once the welcome is paid and the unlock tokens are converted. */
export const KV_BLOOM_STARTED = 'bloom_started';

export interface BloomNote {
  amount: number;
  /** Words after "+N Bloom: ", or '' for an ordinary earning. */
  reason: string;
}

interface BloomState {
  rows: BloomRow[];
  balance: number;
  loaded: boolean;
  /** The latest earnings not yet shown by the note, merged; cleared by takeNote(). */
  note: BloomNote | null;
  refresh(): Promise<void>;
  /**
   * Every launch: the welcome and the token move the first time (kept by a kv flag), 1.2's gift
   * once, then the
   * one-time actions already done, each paid once by its key and within the daily cap, so one the
   * cap refused today pays on a later launch. Safe to call again and again.
   */
  start(
    now: number,
    timeZone: string,
    done: Parameters<typeof onceBackPay>[0],
  ): Promise<void>;
  /** Pays one action if the rules allow; returns the Bloom paid (0 when nothing). */
  earn(action: BloomAction, now?: number, timeZone?: string): Promise<number>;
  /** Pays every action the rules allow, in order; returns the actions paid. */
  earnAll(
    actions: BloomAction[],
    now?: number,
    timeZone?: string,
  ): Promise<BloomAction[]>;
  /**
   * Runs a spend (a transaction on the shared connection, like an unlock's) in the same queue as
   * every earning, so no earning can land inside it and be rolled back with it. Refreshes after.
   */
  spend<T>(step: (database: Db) => Promise<T>): Promise<T>;
  takeNote(): BloomNote | null;
  reset(): void;
}

const EMPTY = { rows: [], balance: 0, loaded: false, note: null };

const db = () => services().db;

/** While above 0, earning is quiet: the demo is being made (see `withoutEarning`). */
let quiet = 0;

/**
 * Runs `step` with earning off: whatever it does is kept in the ledger at 0 Bloom under its
 * usual key, so the demo never pays, then or later.
 */
export async function withoutEarning<T>(step: () => Promise<T>): Promise<T> {
  quiet += 1;
  try {
    return await step();
  } finally {
    quiet -= 1;
  }
}

/** True while the demo is being made: nothing it does earns or costs Bloom. */
export const earningQuiet = (): boolean => quiet > 0;

/** One write at a time. A failed step doesn't stop the ones after it. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(step: () => Promise<T>): Promise<T> {
  const run = queue.then(step, step);
  queue = run.catch(() => {});
  return run;
}

function welcomeReason(unspent: BloomRow[]): string {
  if (unspent.length === 0) return 'welcome';
  const n = unspent.length;
  const m = balance(unspent);
  return n === 1
    ? `welcome. Your 1 cover token is now ${m} Bloom.`
    : `welcome. Your ${n} cover tokens are now ${m} Bloom.`;
}

/**
 * The first time only: 50 welcome Bloom, and each 1.0.0 unlock token as one row under its
 * milestone's key (a spent one at 0), so its milestone is never paid again. `unlock_tokens` and
 * `cover_unlocks` are only read. Returns the welcome note, or null when nothing new was paid.
 */
async function moveOnce(
  now: number,
  timeZone: string,
): Promise<BloomNote | null> {
  const database = await db();
  if ((await kvGet(database, KV_BLOOM_STARTED)) !== null) return null;
  const ledger = await listBloom(database);
  const welcome = rewardFor({ kind: 'welcome' }, ledger, now, timeZone);
  const tokens = convertTokens(await listTokens(database), now, timeZone);
  const added = await addBloom(database, [
    ...(welcome ? [welcome] : []),
    ...tokens,
  ]);
  await kvSet(database, KV_BLOOM_STARTED, String(now));
  const paidWelcome = added.find(r => r.kind === 'welcome');
  if (!paidWelcome) return null;
  const unspent = added.filter(r => r.kind === 'token' && r.amount > 0);
  return { amount: paidWelcome.amount, reason: welcomeReason(unspent) };
}

/**
 * 1.2's gift, once a phone. Its row's key says it was paid, so a later launch pays nothing, nor does
 * a restore of an export that holds the row. Returns what it paid.
 */
async function giveOnce(now: number, timeZone: string): Promise<number> {
  const database = await db();
  const gift = rewardFor(
    { kind: 'gift' },
    await listBloom(database),
    now,
    timeZone,
  );
  if (!gift) return 0;
  const added = await addBloom(database, [gift]);
  return added.length > 0 ? gift.amount : 0;
}

/**
 * Pays the actions the rules allow against the ledger as it grows. A circle paid as created or
 * joined is not paid again the other way.
 */
async function pay(
  actions: BloomAction[],
  now: number,
  timeZone: string,
  demo = false,
): Promise<{ paid: BloomAction[]; amount: number }> {
  const database = await db();
  const ledger = await listBloom(database);
  const keys = new Set(ledger.map(r => r.key));
  const day = localDate(now, timeZone);
  if (demo) {
    const fresh = actions
      .map(action => demoRow(action, now, timeZone))
      .filter(row => !keys.has(row.key));
    await addBloom(database, fresh);
    return { paid: [], amount: 0 };
  }
  const rows: BloomRow[] = [];
  const paid: BloomAction[] = [];
  for (const action of actions) {
    if (action.kind === 'circleCreate' || action.kind === 'circleJoin') {
      const other: BloomAction =
        action.kind === 'circleCreate'
          ? { kind: 'circleJoin', circleId: action.circleId }
          : { kind: 'circleCreate', circleId: action.circleId };
      if (keys.has(reasonKey(other, day))) continue;
    }
    const row = rewardFor(action, ledger, now, timeZone);
    if (!row) continue;
    ledger.push(row);
    keys.add(row.key);
    rows.push(row);
    paid.push(action);
  }
  if (rows.length === 0) return { paid: [], amount: 0 };
  const added = new Set((await addBloom(database, rows)).map(r => r.key));
  const really = paid.filter((_, i) => added.has(rows[i]!.key));
  const amount = rows
    .filter(r => added.has(r.key))
    .reduce((sum, r) => sum + r.amount, 0);
  return { paid: really, amount };
}

export const useBloom = create<BloomState>()((set, get) => {
  /** Adds an ordinary earning to the note. A welcome waiting to be shown keeps its exact words. */
  function noteEarned(amount: number) {
    if (amount <= 0) return;
    const { note } = get();
    if (note === null) set({ note: { amount, reason: '' } });
    else if (note.reason === '')
      set({ note: { amount: note.amount + amount, reason: '' } });
  }

  async function earnAll(
    actions: BloomAction[],
    now: number,
    timeZone: string,
  ): Promise<{ paid: BloomAction[]; amount: number }> {
    // Quiet is read when the action happens, not when its turn in the queue comes.
    const demo = quiet > 0;
    const result = await serial(async () => {
      const welcome = await moveOnce(now, timeZone);
      if (welcome) set({ note: welcome });
      return pay(actions, now, timeZone, demo);
    });
    await get().refresh();
    return result;
  }

  return {
    ...EMPTY,

    async refresh() {
      const rows = await listBloom(await db());
      set({ rows, balance: balance(rows), loaded: true });
    },

    async start(now, timeZone, done) {
      // Back-pay for what was done before Bloom is quiet: the welcome note says hello. While the
      // demo is being made it waits for the next launch, so the demo's circles are never paid.
      const demo = quiet > 0;
      await serial(async () => {
        const welcome = await moveOnce(now, timeZone);
        if (welcome) set({ note: welcome });
        const gift = await giveOnce(now, timeZone);
        if (gift > 0) {
          const { note } = get();
          set({
            note: {
              amount: (note?.amount ?? 0) + gift,
              reason: note?.reason || 'a gift from Stoddle',
            },
          });
        }
        if (!demo) await pay(onceBackPay(done), now, timeZone);
      });
      await get().refresh();
    },

    async earn(action, now = Date.now(), timeZone = deviceTimeZone()) {
      const { amount } = await earnAll([action], now, timeZone);
      noteEarned(amount);
      return amount;
    },

    async earnAll(actions, now = Date.now(), timeZone = deviceTimeZone()) {
      const { paid, amount } = await earnAll(actions, now, timeZone);
      noteEarned(amount);
      return paid;
    },

    async spend(step) {
      try {
        return await serial(async () => step(await db()));
      } finally {
        await get().refresh();
      }
    },

    takeNote() {
      const { note } = get();
      if (note !== null) set({ note: null });
      return note;
    },

    reset() {
      set(EMPTY);
    },
  };
});

/**
 * Pays one everyday action after it has happened. Never throws: earning must never get in the way
 * of what you did. Resolves to the Bloom paid.
 */
export function earnBloom(action: BloomAction): Promise<number> {
  return useBloom
    .getState()
    .earn(action)
    .catch(error => {
      console.warn('[bloom]', error);
      return 0;
    });
}

/** Opening the app on a new day pays once that day: at launch, and each time it comes back. */
export function attachBloom(): () => void {
  const opened = () => {
    earnBloom({ kind: 'open' }).catch(() => {});
  };
  if (AppState.currentState === 'active') opened();
  const subscription = AppState.addEventListener('change', next => {
    if (next === 'active') opened();
  });
  return () => subscription.remove();
}
