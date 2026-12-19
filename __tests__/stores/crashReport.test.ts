// SPDX-License-Identifier: AGPL-3.0-or-later
import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import {
  catchCrashes,
  KV_CRASH_REPORT,
  useCrashReport,
} from '../../src/stores/crashReport';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const globals = globalThis as unknown as { ErrorUtils: unknown };
type Handler = (error: unknown, isFatal?: boolean) => void;

describe('as the app crashes', () => {
  const original = globals.ErrorUtils;
  let handler: Handler;
  const order: string[] = [];
  const before = jest.fn(() => {
    order.push('before');
  });
  const save = jest.fn((_key: string, _value: string) => {
    order.push('save');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    order.length = 0;
    handler = before;
    globals.ErrorUtils = {
      getGlobalHandler: () => handler,
      setGlobalHandler: (next: Handler) => {
        handler = next;
      },
    };
    catchCrashes(save);
  });
  afterEach(() => {
    globals.ErrorUtils = original;
  });

  test('the report is saved first, then the app crashes as it would have', () => {
    const error = new Error('no peer off1secret');
    handler(error, true);
    expect(order).toEqual(['save', 'before']);
    expect(before).toHaveBeenCalledWith(error, true);
    const [key, text] = save.mock.calls[0];
    expect(key).toBe(KV_CRASH_REPORT);
    expect(text).toContain('Error: no peer [removed]');
  });

  test('it still crashes as usual when saving fails', () => {
    save.mockImplementationOnce(() => {
      throw new Error('The database is not open');
    });
    const error = new Error('x');
    expect(() => handler(error, true)).not.toThrow();
    expect(before).toHaveBeenCalledWith(error, true);
  });

  test('an error that does not close the app is not kept', () => {
    handler(new Error('x'), false);
    expect(save).not.toHaveBeenCalled();
    expect(before).toHaveBeenCalledTimes(1);
  });
});

describe('at the next launch', () => {
  let db: Db;
  beforeEach(async () => {
    db = await migratedMemoryDb();
    configureServices({ mesh: {} as never, db: Promise.resolve(db) });
    useCrashReport.getState().forget();
  });

  test('once asked about, the saved copy is gone and the words are still here to show', async () => {
    await kvSet(db, KV_CRASH_REPORT, 'the report');
    await useCrashReport.getState().load();
    await useCrashReport.getState().asked();
    expect(await kvGet(db, KV_CRASH_REPORT)).toBeNull();
    expect(useCrashReport.getState().report).toBe('the report');
  });
});
