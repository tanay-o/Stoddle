// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  balance,
  capRemaining,
  convertTokens,
  demoRow,
  onceBackPay,
  rewardFor,
  unlockRow,
} from '../../src/domain/bloom';
import type { BloomAction, BloomRow } from '../../src/domain/bloom';

const TZ = 'UTC';
const now = Date.UTC(2026, 10, 21, 12, 0);
const DAY = '2026-11-21';

const row = (
  key: string,
  amount: number,
  kind: BloomRow['kind'],
  day = DAY,
): BloomRow => ({ key, amount, kind, ref: null, day, createdAt: now });

const chatRows = (n: number, day = DAY) =>
  Array.from({ length: n }, (_, i) => row(`chat:${day}-${i}`, 1, 'chat', day));

const reading = (milestone: string): BloomAction => ({
  kind: 'reading',
  bookId: 'b1',
  readNumber: 1,
  milestone: milestone as never,
});

describe('bloom rules', () => {
  it('welcome pays 50 once', () => {
    const paid = rewardFor({ kind: 'welcome' }, [], now, TZ);
    expect(paid?.amount).toBe(50);
    expect(rewardFor({ kind: 'welcome' }, [paid!], now, TZ)).toBeNull();
  });

  it('reading milestones pay the spec amounts', () => {
    const pay = (m: string) => rewardFor(reading(m), [], now, TZ)?.amount;
    expect(pay('scan')).toBe(10);
    expect(pay('q25')).toBe(10);
    expect(pay('q50')).toBe(10);
    expect(pay('q75')).toBe(10);
    expect(pay('finish')).toBe(30);
    expect(pay('streak:2026-11-21')).toBe(15);
    expect(pay('meetup:e1')).toBe(15);
    expect(rewardFor(reading('q50'), [], now, TZ)?.key).toBe('read:b1:1:q50');
  });

  it('photographing a whole book pays 20 once, also past the daily limit', () => {
    const photos = { kind: 'photos', bookId: 'b1' } as const;
    const full = [row('about', 40, 'about')];
    expect(capRemaining(full, full[0]!.day)).toBe(0);
    const paid = rewardFor(photos, full, now, TZ);
    expect(paid).toMatchObject({ key: 'photos:b1', amount: 20, ref: 'b1' });
    // It leaves the day's limit alone, and never pays again.
    expect(capRemaining([paid!], paid!.day)).toBe(40);
    expect(rewardFor(photos, [paid!], now, TZ)).toBeNull();
  });

  it('chat pays 1, ten a day', () => {
    const ledger = chatRows(10);
    expect(
      rewardFor({ kind: 'chat', messageId: 'm11' }, ledger, now, TZ),
    ).toBeNull();
    const next = Date.UTC(2026, 10, 22, 12, 0);
    expect(
      rewardFor({ kind: 'chat', messageId: 'm11' }, ledger, next, TZ)?.amount,
    ).toBe(1);
  });

  it('the day follows the time zone', () => {
    const t = Date.UTC(2026, 10, 21, 23, 30);
    expect(rewardFor({ kind: 'open' }, [], t, 'Asia/Kolkata')?.day).toBe(
      '2026-11-22',
    );
    expect(rewardFor({ kind: 'open' }, [], t, 'Asia/Kolkata')?.key).toBe(
      'open:2026-11-22',
    );
  });

  it('open pays 2 once a day', () => {
    const first = rewardFor({ kind: 'open' }, [], now, TZ)!;
    expect(first.amount).toBe(2);
    expect(rewardFor({ kind: 'open' }, [first], now, TZ)).toBeNull();
  });

  it('log is 5, three a day; nearby is 2, five a day', () => {
    const logs = [1, 2, 3].map(i => row(`log:s${i}`, 5, 'log'));
    expect(
      rewardFor({ kind: 'log', sessionId: 's4' }, logs, now, TZ),
    ).toBeNull();
    expect(
      rewardFor({ kind: 'log', sessionId: 's3' }, [], now, TZ)?.amount,
    ).toBe(5);
    const near = [1, 2, 3, 4, 5].map(i => row(`nearby:a${i}`, 2, 'nearby'));
    expect(
      rewardFor({ kind: 'nearby', address: 'a6' }, near, now, TZ),
    ).toBeNull();
  });

  it('the daily cap trims', () => {
    const ledger = [row('x', 38, 'picture')];
    expect(
      rewardFor({ kind: 'log', sessionId: 's1' }, ledger, now, TZ)?.amount,
    ).toBe(2);
    const full = [row('x', 40, 'picture')];
    expect(
      rewardFor({ kind: 'log', sessionId: 's1' }, full, now, TZ),
    ).toBeNull();
    expect(rewardFor(reading('scan'), full, now, TZ)?.amount).toBe(10);
    expect(capRemaining(ledger, DAY)).toBe(2);
    expect(capRemaining(full, DAY)).toBe(0);
    expect(capRemaining([], DAY)).toBe(40);
  });

  it('welcome, reading, import, token and unlock stay out of the cap', () => {
    const ledger = [
      row('welcome', 50, 'welcome'),
      row('read:b:1:scan', 10, 'reading'),
      row('import:x:b', 1, 'import'),
      row('read:b:1:q25', 20, 'token'),
      row('unlock:b:1', -20, 'unlock'),
    ];
    expect(capRemaining(ledger, DAY)).toBe(40);
  });

  it('only the same day counts toward the cap', () => {
    expect(capRemaining([row('x', 40, 'picture', '2026-11-20')], DAY)).toBe(40);
  });

  it('imports stop at 50 per batch and do not touch the daily cap', () => {
    const batch = Array.from({ length: 50 }, (_, i) =>
      row(`import:B:b${i}`, 1, 'import'),
    );
    expect(
      rewardFor(
        { kind: 'import', batchId: 'B', bookId: 'b50' },
        batch,
        now,
        TZ,
      ),
    ).toBeNull();
    expect(
      rewardFor({ kind: 'import', batchId: 'C', bookId: 'b0' }, batch, now, TZ)
        ?.amount,
    ).toBe(1);
    expect(capRemaining(batch, DAY)).toBe(40);
  });

  it('once-only kinds and keys pay once', () => {
    const p = rewardFor({ kind: 'picture' }, [], now, TZ)!;
    expect(p.amount).toBe(10);
    expect(rewardFor({ kind: 'picture' }, [p], now, TZ)).toBeNull();
    expect(rewardFor({ kind: 'about' }, [], now, TZ)?.amount).toBe(10);
    expect(rewardFor({ kind: 'dial' }, [], now, TZ)?.amount).toBe(5);
    expect(rewardFor({ kind: 'gem', gemId: 'log' }, [], now, TZ)?.key).toBe(
      'gem:log',
    );
    expect(
      rewardFor({ kind: 'rate', bookId: 'b', readNumber: 2 }, [], now, TZ)?.key,
    ).toBe('rate:b:2');
    expect(
      rewardFor({ kind: 'circleCreate', circleId: 'c' }, [], now, TZ)?.key,
    ).toBe('circle_create:c');
    expect(
      rewardFor({ kind: 'circleJoin', circleId: 'c' }, [], now, TZ)?.amount,
    ).toBe(10);
  });

  it('convertTokens pays 20 or 40, and 0 for a spent token', () => {
    const rows = convertTokens(
      [
        {
          bookId: 'b1',
          readNumber: 1,
          milestone: 'q25',
          betterOdds: false,
          spentAt: null,
        },
        {
          bookId: 'b1',
          readNumber: 1,
          milestone: 'finish',
          betterOdds: true,
          spentAt: null,
        },
        {
          bookId: 'b1',
          readNumber: 1,
          milestone: 'q50',
          betterOdds: false,
          spentAt: 5,
        },
      ],
      now,
      TZ,
    );
    expect(rows.map(r => [r.key, r.amount, r.kind])).toEqual([
      ['read:b1:1:q25', 20, 'token'],
      ['read:b1:1:finish', 40, 'token'],
      ['read:b1:1:q50', 0, 'token'],
    ]);
  });

  it('back-pay cannot pay a converted milestone', () => {
    const converted = convertTokens(
      [
        {
          bookId: 'b1',
          readNumber: 1,
          milestone: 'q25',
          betterOdds: false,
          spentAt: 9,
        },
      ],
      now,
      TZ,
    );
    expect(rewardFor(reading('q25'), converted, now, TZ)).toBeNull();
  });

  it('balance sums amounts, unlock rows included', () => {
    const u = unlockRow('b1', 77, now, TZ);
    expect(u.amount).toBe(-20);
    expect(u.key).toBe('unlock:b1:77');
    expect(u.kind).toBe('unlock');
    expect(balance([row('welcome', 50, 'welcome'), u])).toBe(30);
  });

  it('onceBackPay lists what was done and nothing for false flags', () => {
    expect(
      onceBackPay({
        picture: true,
        about: false,
        dial: true,
        circlesCreated: ['c1', 'c2'],
        circlesJoined: ['c3'],
        gems: ['log', 'me'],
        photographed: ['b1', 'b2'],
      }),
    ).toEqual([
      { kind: 'picture' },
      { kind: 'dial' },
      { kind: 'circleCreate', circleId: 'c1' },
      { kind: 'circleCreate', circleId: 'c2' },
      { kind: 'circleJoin', circleId: 'c3' },
      { kind: 'gem', gemId: 'log' },
      { kind: 'gem', gemId: 'me' },
      { kind: 'photos', bookId: 'b1' },
      { kind: 'photos', bookId: 'b2' },
    ]);
    expect(
      onceBackPay({
        picture: false,
        about: false,
        dial: false,
        circlesCreated: [],
        circlesJoined: [],
        gems: [],
        photographed: [],
      }),
    ).toEqual([]);
  });
});

describe('demoRow', () => {
  const at = Date.UTC(2026, 10, 21, 12);
  const tz = 'Europe/London';

  test('keeps the key at 0 Bloom, so the demo never pays later', () => {
    const kept = demoRow({ kind: 'circleCreate', circleId: 'c1' }, at, tz);
    expect(kept).toMatchObject({
      key: 'circle_create:c1',
      amount: 0,
      kind: 'demo',
    });
    expect(
      rewardFor({ kind: 'circleCreate', circleId: 'c1' }, [kept], at, tz),
    ).toBeNull();
  });

  test("demo rows don't use up today's limits or cap", () => {
    const ledger = Array.from({ length: 5 }, (_, i) =>
      demoRow({ kind: 'log', sessionId: `s${i}` }, at, tz),
    );
    expect(
      rewardFor({ kind: 'log', sessionId: 'real' }, ledger, at, tz)?.amount,
    ).toBe(5);
    expect(balance(ledger)).toBe(0);
  });
});
