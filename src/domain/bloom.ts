// SPDX-License-Identifier: AGPL-3.0-or-later
import type { GemId } from './gems';
import type { MilestoneKey, TokenGrant } from './unlocks';
import { localDate } from './week';

export const WELCOME_BLOOM = 50;
/** 1.2's gift to every phone, new or updated (user's decision 2026-12-27). */
export const GIFT_BLOOM = 100;
export const EVERYDAY_DAILY_CAP = 40;
export const IMPORT_CAP = 50;
export const UNLOCK_COST = { normal: 20 } as const;
export const TOKEN_BLOOM = { normal: 20, better: 40 } as const;

export type BloomAction =
  | { kind: 'welcome' }
  | { kind: 'gift' }
  | {
      kind: 'reading';
      bookId: string;
      readNumber: number;
      milestone: MilestoneKey;
    }
  /** Your copy's front, spine and back are all photographed. */
  | { kind: 'photos'; bookId: string }
  | { kind: 'open' }
  | { kind: 'log'; sessionId: string }
  | { kind: 'timed'; sessionId: string; minutes: number }
  | { kind: 'rate'; bookId: string; readNumber: number }
  | { kind: 'chat'; messageId: string }
  | { kind: 'circleCreate'; circleId: string }
  | { kind: 'circleJoin'; circleId: string }
  | { kind: 'nearby'; address: string }
  | { kind: 'import'; batchId: string; bookId: string }
  | { kind: 'picture' }
  | { kind: 'about' }
  | { kind: 'dial' }
  | { kind: 'gem'; gemId: GemId };

export interface BloomRow {
  key: string;
  amount: number;
  kind: BloomAction['kind'] | 'token' | 'unlock' | 'demo';
  ref: string | null;
  day: string;
  createdAt: number;
}

/** Every amount and limit in one place, so the Bloom screen reads the same numbers. */
export const RULES = {
  welcome: { amount: WELCOME_BLOOM },
  gift: { amount: GIFT_BLOOM },
  reading: { scan: 10, quarter: 10, finish: 30, streak: 15, meetup: 15 },
  photos: { amount: 20 },
  open: { amount: 2, perDay: 1 },
  log: { amount: 5, perDay: 3 },
  rate: { amount: 5 },
  timed: { amount: 1, everyMinutes: 10, amountPerDay: 10 },
  chat: { amount: 1, perDay: 10 },
  circleCreate: { amount: 10 },
  circleJoin: { amount: 10 },
  nearby: { amount: 2, perDay: 5 },
  import: { amount: 1, perBatch: IMPORT_CAP },
  picture: { amount: 10 },
  about: { amount: 10 },
  dial: { amount: 5 },
  gem: { amount: 10 },
} as const;

/** Kinds that sit outside the daily cap. */
const OUTSIDE_CAP: ReadonlySet<BloomRow['kind']> = new Set([
  'welcome',
  'gift',
  'reading',
  'photos',
  'import',
  'token',
  'unlock',
]);

const PER_DAY: Partial<Record<BloomRow['kind'], number>> = {
  open: RULES.open.perDay,
  log: RULES.log.perDay,
  chat: RULES.chat.perDay,
  nearby: RULES.nearby.perDay,
};

function readingAmount(milestone: MilestoneKey): number {
  if (milestone === 'scan') return RULES.reading.scan;
  if (milestone === 'finish') return RULES.reading.finish;
  if (milestone.startsWith('streak:')) return RULES.reading.streak;
  if (milestone.startsWith('meetup:')) return RULES.reading.meetup;
  return RULES.reading.quarter;
}

export function reasonKey(action: BloomAction, day: string): string {
  switch (action.kind) {
    case 'welcome':
    case 'picture':
    case 'about':
    case 'dial':
      return action.kind;
    // Named after its version, so another gift could follow.
    case 'gift':
      return 'gift:1.2';
    case 'reading':
      return `read:${action.bookId}:${action.readNumber}:${action.milestone}`;
    case 'photos':
      return `photos:${action.bookId}`;
    case 'open':
      return `open:${day}`;
    case 'log':
      return `log:${action.sessionId}`;
    case 'timed':
      return `timed:${action.sessionId}`;
    case 'rate':
      return `rate:${action.bookId}:${action.readNumber}`;
    case 'chat':
      return `chat:${action.messageId}`;
    case 'circleCreate':
      return `circle_create:${action.circleId}`;
    case 'circleJoin':
      return `circle_join:${action.circleId}`;
    case 'nearby':
      return `nearby:${action.address}`;
    case 'import':
      return `import:${action.batchId}:${action.bookId}`;
    case 'gem':
      return `gem:${action.gemId}`;
  }
}

function amountOf(action: BloomAction): number {
  switch (action.kind) {
    case 'reading':
      return readingAmount(action.milestone);
    case 'welcome':
      return RULES.welcome.amount;
    case 'timed':
      return (
        Math.floor(action.minutes / RULES.timed.everyMinutes) *
        RULES.timed.amount
      );
    default:
      return RULES[action.kind].amount;
  }
}

function refOf(action: BloomAction): string | null {
  switch (action.kind) {
    case 'reading':
    case 'photos':
    case 'rate':
      return action.bookId;
    case 'log':
    case 'timed':
      return action.sessionId;
    case 'chat':
      return action.messageId;
    case 'circleCreate':
    case 'circleJoin':
      return action.circleId;
    case 'nearby':
      return action.address;
    case 'import':
      return action.bookId;
    case 'gem':
      return action.gemId;
    default:
      return null;
  }
}

export function capRemaining(ledger: BloomRow[], day: string): number {
  const used = ledger
    .filter(r => r.day === day && !OUTSIDE_CAP.has(r.kind))
    .reduce((sum, r) => sum + r.amount, 0);
  return Math.max(0, EVERYDAY_DAILY_CAP - used);
}

/** The row this action earns now, or null when it was paid already or a limit is reached. */
export function rewardFor(
  action: BloomAction,
  ledger: BloomRow[],
  now: number,
  timeZone: string,
): BloomRow | null {
  const day = localDate(now, timeZone);
  const key = reasonKey(action, day);
  if (ledger.some(r => r.key === key)) return null;

  let amount = amountOf(action);
  if (action.kind === 'import') {
    const prefix = `import:${action.batchId}:`;
    if (
      ledger.filter(r => r.key.startsWith(prefix)).length >=
      RULES.import.perBatch
    )
      return null;
  }
  const limit = PER_DAY[action.kind];
  if (
    limit !== undefined &&
    ledger.filter(r => r.kind === action.kind && r.day === day).length >= limit
  )
    return null;
  if (action.kind === 'timed') {
    const today = ledger
      .filter(r => r.kind === 'timed' && r.day === day)
      .reduce((sum, r) => sum + r.amount, 0);
    amount = Math.min(amount, RULES.timed.amountPerDay - today);
    if (amount <= 0) return null;
  }
  if (!OUTSIDE_CAP.has(action.kind)) {
    amount = Math.min(amount, capRemaining(ledger, day));
    if (amount <= 0) return null;
  }
  return {
    key,
    amount,
    kind: action.kind,
    ref: refOf(action),
    day,
    createdAt: now,
  };
}

export function balance(ledger: BloomRow[]): number {
  return ledger.reduce((sum, r) => sum + r.amount, 0);
}

/** Tokens become Bloom rows. A spent token gets a 0 row, so back-pay never pays its milestone again. */
export function convertTokens(
  tokens: (TokenGrant & { spentAt: number | null })[],
  now: number,
  timeZone: string,
): BloomRow[] {
  const day = localDate(now, timeZone);
  return tokens.map(t => ({
    key: `read:${t.bookId}:${t.readNumber}:${t.milestone}`,
    amount:
      t.spentAt !== null
        ? 0
        : t.betterOdds
        ? TOKEN_BLOOM.better
        : TOKEN_BLOOM.normal,
    kind: 'token' as const,
    ref: t.bookId,
    day,
    createdAt: now,
  }));
}

/**
 * What the demo's actions leave in the ledger: their usual key at 0 Bloom, so the demo's books,
 * sessions and circles can never be paid later, by back-pay or a later launch. As `demo` rows
 * they count toward no daily limit or cap.
 */
export function demoRow(
  action: BloomAction,
  now: number,
  timeZone: string,
): BloomRow {
  const day = localDate(now, timeZone);
  return {
    key: reasonKey(action, day),
    amount: 0,
    kind: 'demo',
    ref: refOf(action),
    day,
    createdAt: now,
  };
}

export function unlockRow(
  bookId: string,
  coverId: number,
  now: number,
  timeZone: string,
): BloomRow {
  return {
    key: `unlock:${bookId}:${coverId}`,
    amount: -UNLOCK_COST.normal,
    kind: 'unlock',
    ref: bookId,
    day: localDate(now, timeZone),
    createdAt: now,
  };
}

/** The once-only actions already done, to pay for when Bloom first arrives. */
export function onceBackPay(done: {
  picture: boolean;
  about: boolean;
  dial: boolean;
  circlesCreated: string[];
  circlesJoined: string[];
  gems: GemId[];
  photographed: string[];
}): BloomAction[] {
  const actions: BloomAction[] = [];
  if (done.picture) actions.push({ kind: 'picture' });
  if (done.about) actions.push({ kind: 'about' });
  if (done.dial) actions.push({ kind: 'dial' });
  for (const circleId of done.circlesCreated)
    actions.push({ kind: 'circleCreate', circleId });
  for (const circleId of done.circlesJoined)
    actions.push({ kind: 'circleJoin', circleId });
  for (const gemId of done.gems) actions.push({ kind: 'gem', gemId });
  for (const bookId of done.photographed)
    actions.push({ kind: 'photos', bookId });
  return actions;
}
