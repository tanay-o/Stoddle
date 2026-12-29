// SPDX-License-Identifier: AGPL-3.0-or-later
import { addBloom, listBloom } from '../../src/data/bloom';
import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import {
  listTokens,
  listUnlocks,
  spendBloomAndUnlock,
} from '../../src/data/unlocks';
import { unlockRow } from '../../src/domain/bloom';
import type { LibraryBook } from '../../src/domain/library';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { KV_BLOOM_STARTED, useBloom } from '../../src/stores/bloom';
import { useIdentity } from '../../src/stores/identity';
import { configureServices } from '../../src/stores/services';
import { useUnlocks } from '../../src/stores/unlocks';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

const NOW = Date.UTC(2026, 10, 21, 12);
const DAY = 86_400_000;
const NOTHING = {
  picture: false,
  about: false,
  dial: false,
  circlesCreated: [],
  circlesJoined: [],
  gems: [],
  photographed: [],
};
const bloom = () => useBloom.getState();

/** A token as 1.0.0 kept it, written straight into its table. */
async function seedToken(
  bookId: string,
  milestone: string,
  betterOdds: boolean,
  spentAt: number | null,
) {
  await db.execute(
    `INSERT INTO unlock_tokens (book_id, read_number, milestone, better_odds, earned_at, spent_at)
     VALUES (?, 1, ?, ?, 1, ?)`,
    [bookId, milestone, betterOdds ? 1 : 0, spentAt],
  );
}
async function seedCover(bookId: string, coverId: number) {
  await db.execute(
    `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
     VALUES (?, ?, 'rare', 1, 2, ?)`,
    [bookId, coverId, `data:${coverId}`],
  );
}

const book = (id: string): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 0,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
});

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  bloom().reset();
  useUnlocks.getState().reset();
});

test('a new install starts at 150: the welcome and 1.2’s gift', async () => {
  await bloom().start(NOW, 'UTC', NOTHING);
  expect(bloom().balance).toBe(150);
  expect(bloom().loaded).toBe(true);
  expect(bloom().takeNote()).toEqual({ amount: 150, reason: 'welcome' });
  expect(bloom().takeNote()).toBeNull();
  expect(await kvGet(db, KV_BLOOM_STARTED)).not.toBeNull();
  // The next launch pays nothing more and says nothing.
  await bloom().start(NOW + DAY, 'UTC', NOTHING);
  expect(bloom().balance).toBe(150);
  expect(bloom().note).toBeNull();
});

test('an updated install converts tokens once', async () => {
  await seedToken('a', 'q25', false, null);
  await seedToken('a', 'finish', true, null);
  await seedToken('b', 'q25', false, 5);
  await seedCover('b', 7);
  const covers = await listUnlocks(db);

  await bloom().start(NOW, 'UTC', NOTHING);
  expect(bloom().balance).toBe(210);
  expect(bloom().takeNote()).toEqual({
    amount: 150,
    reason: 'welcome. Your 2 cover tokens are now 60 Bloom.',
  });
  await bloom().start(NOW + DAY, 'UTC', NOTHING);
  expect(bloom().balance).toBe(210);
  expect(bloom().note).toBeNull();

  expect(await listUnlocks(db)).toEqual(covers);
  expect(await listTokens(db)).toHaveLength(3);
  expect((await listBloom(db)).map(r => `${r.key}=${r.amount}`)).toEqual([
    'welcome=50',
    'read:a:1:finish=40',
    'read:a:1:q25=20',
    'read:b:1:q25=0',
    'gift:1.2=100',
  ]);
});

test('one unspent token reads in the singular', async () => {
  await seedToken('a', 'q25', false, null);
  await bloom().start(NOW, 'UTC', NOTHING);
  expect(bloom().takeNote()).toEqual({
    amount: 150,
    reason: 'welcome. Your 1 cover token is now 20 Bloom.',
  });
});

test('two launches at once still pay the welcome and the tokens once', async () => {
  await seedToken('a', 'q25', false, null);
  await Promise.all([
    bloom().start(NOW, 'UTC', NOTHING),
    bloom().start(NOW, 'UTC', NOTHING),
  ]);
  expect(bloom().balance).toBe(170);
  expect(await listBloom(db)).toHaveLength(3);
});

test('syncProgress back-pay skips converted milestones', async () => {
  // 60% of the book: q25 and q50 passed. The q25 token was spent on a cover.
  await seedToken('b', 'q25', false, 5);
  await seedCover('b', 7);
  await bloom().start(NOW, 'UTC', NOTHING);
  expect(bloom().balance).toBe(150);
  const session = {
    id: 's1',
    bookId: 'b',
    startPage: 0,
    endPage: 180,
    minutes: 10,
    endedAt: 5,
    source: 'manual' as const,
    notes: NO_NOTES,
  };
  const paid = await useUnlocks
    .getState()
    .syncProgress([book('b')], [session], [], NOW);
  expect(paid).toEqual([
    { kind: 'reading', bookId: 'b', readNumber: 1, milestone: 'q50' },
  ]);
  expect(bloom().balance).toBe(160);
  // The next refresh pays nothing again.
  expect(
    await useUnlocks.getState().syncProgress([book('b')], [session], [], NOW),
  ).toEqual([]);
  expect(bloom().balance).toBe(160);
});

test('reading paid before the first start still waits for the token move, so a spent token is never paid twice', async () => {
  await seedToken('b', 'scan', false, 5);
  await seedToken('c', 'scan', false, null);
  await useUnlocks
    .getState()
    .earn(
      { bookId: 'b', readNumber: 1, milestone: 'scan', betterOdds: false },
      NOW,
    );
  await useUnlocks
    .getState()
    .earn(
      { bookId: 'c', readNumber: 1, milestone: 'scan', betterOdds: false },
      NOW,
    );
  // Welcome 50, b's spent scan 0, c's unspent scan 20 (not the 10 a fresh scan pays). The gift
  // comes with the start.
  expect(bloom().balance).toBe(70);
  await bloom().start(NOW, 'UTC', NOTHING);
  expect(bloom().balance).toBe(170);
});

test('one-time actions already done are paid on every launch until paid, within the daily cap', async () => {
  const done = {
    ...NOTHING,
    gems: ['events' as const],
    circlesCreated: ['c1', 'c2', 'c3', 'c4'],
  };
  await bloom().start(NOW, 'UTC', done);
  // Welcome 50 and the gift's 100 are outside the cap; the four circles fill today's 40, so the gem waits.
  expect(bloom().balance).toBe(190);
  // The note stays the welcome; back-pay is quiet.
  expect(bloom().takeNote()).toEqual({ amount: 150, reason: 'welcome' });
  await bloom().start(NOW + 1000, 'UTC', done);
  expect(bloom().balance).toBe(190);
  await bloom().start(NOW + DAY, 'UTC', done);
  expect(bloom().balance).toBe(200);
  await bloom().start(NOW + 2 * DAY, 'UTC', done);
  expect(bloom().balance).toBe(200);
  expect(bloom().note).toBeNull();
});

test('books photographed before are paid for once, quietly, past the limit', async () => {
  const done = { ...NOTHING, photographed: ['b1', 'b2', 'b3'] };
  await bloom().start(NOW, 'UTC', done);
  expect(bloom().balance).toBe(150 + 60);
  expect(bloom().takeNote()).toEqual({ amount: 150, reason: 'welcome' });
  await bloom().start(NOW + DAY, 'UTC', done);
  expect(bloom().balance).toBe(150 + 60);
  expect(bloom().note).toBeNull();
});

test('a circle paid as joined is not paid again as created', async () => {
  await bloom().start(NOW, 'UTC', { ...NOTHING, circlesJoined: ['c1'] });
  await bloom().start(NOW + DAY, 'UTC', {
    ...NOTHING,
    circlesCreated: ['c1'],
  });
  expect(bloom().balance).toBe(160);
});

test('earn pays once, and close earnings merge into one note', async () => {
  await bloom().start(NOW, 'UTC', NOTHING);
  bloom().takeNote();
  expect(await bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC')).toBe(
    5,
  );
  expect(await bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC')).toBe(
    0,
  );
  expect(
    await bloom().earn({ kind: 'chat', messageId: 'm1' }, NOW, 'UTC'),
  ).toBe(1);
  expect(bloom().balance).toBe(156);
  expect(bloom().takeNote()).toEqual({ amount: 6, reason: '' });
  expect(bloom().takeNote()).toBeNull();
});

test('reset returns to 150', async () => {
  await bloom().start(NOW, 'UTC', NOTHING);
  await bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC');
  expect(bloom().balance).toBe(155);
  await useIdentity.getState().reset();
  expect(bloom().balance).toBe(0);
  expect(bloom().loaded).toBe(false);
  await bloom().start(NOW, 'UTC', NOTHING);
  expect(bloom().balance).toBe(150);
  expect(bloom().takeNote()).toEqual({ amount: 150, reason: 'welcome' });
});

describe('spend runs in the same queue as earnings', () => {
  const pause = () => new Promise<void>(done => setTimeout(done, 20));

  test('an earn requested during a spend that rolls back still lands in the ledger', async () => {
    await bloom().start(NOW, 'UTC', NOTHING);
    // A spend that opens a transaction, waits, then rolls back, as a short unlock does.
    const spending = bloom().spend(async database => {
      await database.execute('BEGIN');
      await pause();
      await database.execute('ROLLBACK');
      return 'short' as const;
    });
    const earning = bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC');
    expect(await spending).toBe('short');
    expect(await earning).toBe(5);
    expect((await listBloom(db)).map(r => r.key)).toContain('log:s1');
    expect(bloom().balance).toBe(155);
  });

  test('an earn during a real unlock that ends short still lands', async () => {
    await bloom().start(NOW, 'UTC', NOTHING);
    const spending = bloom().spend(database =>
      spendBloomAndUnlock(database, {
        bookId: 'b',
        coverId: 1,
        readNumber: 1,
        image: 'data:1',
        cost: { ...unlockRow('b', 1, NOW, 'UTC'), amount: -160 },
      }),
    );
    const earning = bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC');
    expect(await spending).toBe('short');
    expect(await earning).toBe(5);
    expect(bloom().balance).toBe(155);
    expect(await listUnlocks(db)).toEqual([]);
  });

  test('a spend that throws does not stop the earnings after it', async () => {
    await bloom().start(NOW, 'UTC', NOTHING);
    const spending = bloom().spend(async () => {
      throw new Error('disk');
    });
    const earning = bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC');
    await expect(spending).rejects.toThrow('disk');
    expect(await earning).toBe(5);
  });
});

describe('1.2’s gift of 100', () => {
  const gifts = async () =>
    (await listBloom(db)).filter(r => r.kind === 'gift').map(r => r.amount);

  test('a phone that had Bloom already gets it once, with its own words', async () => {
    await kvSet(db, KV_BLOOM_STARTED, '1');
    await bloom().start(NOW, 'UTC', NOTHING);
    expect(bloom().balance).toBe(100);
    expect(bloom().takeNote()).toEqual({
      amount: 100,
      reason: 'a gift from Stoddle',
    });
    await bloom().start(NOW + DAY, 'UTC', NOTHING);
    expect(await gifts()).toEqual([100]);
    expect(bloom().note).toBeNull();
  });

  test('two launches at once pay it once', async () => {
    await Promise.all([
      bloom().start(NOW, 'UTC', NOTHING),
      bloom().start(NOW, 'UTC', NOTHING),
    ]);
    expect(await gifts()).toEqual([100]);
  });

  test('it leaves the day’s limit alone', async () => {
    await bloom().start(NOW, 'UTC', NOTHING);
    expect(
      await bloom().earn({ kind: 'log', sessionId: 's1' }, NOW, 'UTC'),
    ).toBe(5);
  });

  test('a restored export that holds it doesn’t pay it twice', async () => {
    await addBloom(db, [
      {
        key: 'gift:1.2',
        amount: 100,
        kind: 'gift',
        ref: null,
        day: '2026-12-28',
        createdAt: 1,
      },
    ]);
    await bloom().start(NOW, 'UTC', NOTHING);
    expect(await gifts()).toEqual([100]);
  });
});
