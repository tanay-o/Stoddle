// SPDX-License-Identifier: AGPL-3.0-or-later
import { insertBook, listBooks, listSessions } from '../../src/data/library';
import { saveExportFile } from '../../src/data/exportData';
import type { Db } from '../../src/data/schema';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { Role } from '../../src/mesh/MeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { planRestoreFrom, restore } from '../../src/stores/exportData';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { circlesLeftAlone, useStartOver } from '../../src/stores/startOver';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock('../../src/data/exportData', () => ({
  ...jest.requireActual('../../src/data/exportData'),
  saveExportFile: jest.fn(async () => 'saved'),
}));
const saveFile = saveExportFile as jest.Mock;

const book: LibraryBook = {
  id: 'b1',
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: 'oxblood',
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: 4,
  review: 'Long and kind.',
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
};

let db: Db;
let mesh: FakeMeshService;
const over = () => useStartOver.getState();

beforeEach(async () => {
  saveFile.mockClear();
  over().forget();
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useProfiles.getState().reset();
  await useIdentity.getState().completeOnboarding('Ada');
  await insertBook(db, book);
  await useLibrary.getState().refresh();
});

test('nothing is erased before a copy is saved', async () => {
  await expect(over().erase()).resolves.toBe(false);
  saveFile.mockResolvedValueOnce('cancelled');
  await expect(over().save()).resolves.toBe(false);
  await expect(over().erase()).resolves.toBe(false);
  saveFile.mockRejectedValueOnce(new Error('disk full'));
  await expect(over().save()).rejects.toThrow('disk full');
  await expect(over().erase()).resolves.toBe(false);
  expect(await listBooks(db)).toHaveLength(1);
  expect(useIdentity.getState().phase).toBe('ready');
});

test('erased, then brought back from the saved copy with no file to find', async () => {
  await useLibrary.getState().refresh();
  await expect(over().save()).resolves.toBe(true);
  // What was kept is what was saved to the file.
  expect(saveFile.mock.calls[0][1]).toBe(over().copy);
  await expect(over().erase()).resolves.toBe(true);
  expect(useIdentity.getState().phase).toBe('onboarding');
  expect(await listBooks(db)).toEqual([]);
  expect(await listSessions(db)).toEqual([]);

  const planned = await planRestoreFrom(over().copy!);
  if (!planned.ok) throw new Error(planned.error);
  await restore(planned.plan);
  expect(await listBooks(db)).toEqual([
    expect.objectContaining({ id: 'b1', rating: 4, review: 'Long and kind.' }),
  ]);
  expect(useProfiles.getState().active()?.name).toBe('Ada');
});

test('names the circles that would have no admin left', async () => {
  const add = (id: string) =>
    db.execute('INSERT INTO rooms (id, name, joined_at) VALUES (?, ?, 1)', [
      id,
      id,
    ]);
  for (const id of ['alone', 'shared', 'empty', 'member']) await add(id);
  jest
    .spyOn(mesh, 'roles')
    .mockImplementation(async (id): Promise<Record<string, Role>> => {
      if (id === 'alone') return { off1me: 'admin', off1b: 'member' };
      if (id === 'shared') return { off1me: 'admin', off1b: 'admin' };
      if (id === 'empty') return { off1me: 'admin' };
      return { off1me: 'member', off1b: 'admin' };
    });
  await expect(circlesLeftAlone()).resolves.toEqual(['alone']);
});
