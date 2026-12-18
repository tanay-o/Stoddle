// SPDX-License-Identifier: AGPL-3.0-or-later
import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import type { LogDraft } from '../../src/domain/logDraft';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useLibrary } from '../../src/stores/library';
import { KV_LOG_DRAFT, useLogDraft } from '../../src/stores/logDraft';
import { useLogPage } from '../../src/stores/logPage';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

const draft: LogDraft = {
  v: 1,
  bookId: 'b1',
  startPage: 120,
  endPage: 142,
  minutes: 14,
  quote: 'In a hole',
  quotePage: '',
  thought: '',
  tab: 'quotes',
};

function withBooks(ids: string[]) {
  useLibrary.setState({
    loaded: true,
    books: ids.map(id => ({ id })) as never,
  });
}

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useLogPage.setState({ open: null, minimized: false });
});

afterEach(() => jest.useRealTimers());

test('save writes the draft half a second later', async () => {
  jest.useFakeTimers();
  useLogDraft.getState().save(draft);
  expect(await kvGet(db, KV_LOG_DRAFT)).toBeNull();
  jest.advanceTimersByTime(500);
  jest.useRealTimers();
  await useLogDraft.getState().flush();
  expect(JSON.parse((await kvGet(db, KV_LOG_DRAFT)) ?? 'null')).toEqual(draft);
});

test('flush writes at once, clear removes it', async () => {
  useLogDraft.getState().save(draft);
  await useLogDraft.getState().flush();
  expect(JSON.parse((await kvGet(db, KV_LOG_DRAFT)) ?? 'null')).toEqual(draft);
  await useLogDraft.getState().clear();
  expect(JSON.parse((await kvGet(db, KV_LOG_DRAFT)) ?? 'null')).toBeNull();
});

test('clear drops a save still waiting', async () => {
  jest.useFakeTimers();
  useLogDraft.getState().save(draft);
  const cleared = useLogDraft.getState().clear();
  jest.advanceTimersByTime(1000);
  jest.useRealTimers();
  await cleared;
  expect(JSON.parse((await kvGet(db, KV_LOG_DRAFT)) ?? 'null')).toBeNull();
});

test('restores a draft as a minimized page', async () => {
  withBooks(['b1']);
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(draft));
  await useLogDraft.getState().restoreDraft();
  const page = useLogPage.getState();
  expect(page.open?.bookId).toBe('b1');
  expect(page.open?.draft).toEqual(draft);
  expect(page.minimized).toBe(true);
});

test('a draft for a deleted book is cleared and opens nothing', async () => {
  withBooks(['other']);
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(draft));
  await useLogDraft.getState().restoreDraft();
  expect(useLogPage.getState().open).toBeNull();
  expect(JSON.parse((await kvGet(db, KV_LOG_DRAFT)) ?? 'null')).toBeNull();
});

test('a waiting re-read comes back as one (1.1)', async () => {
  withBooks(['b1']);
  await kvSet(
    db,
    KV_LOG_DRAFT,
    JSON.stringify({ ...draft, finished: 'reread' }),
  );
  await useLogDraft.getState().restoreDraft();
  expect(useLogPage.getState().open?.as).toEqual({
    mode: 'new',
    finished: 'reread',
  });
});
