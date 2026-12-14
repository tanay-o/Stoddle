// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your own lists of books (0.10.0): Me's shelf wheel shows them after the five piles, and a book's
 * Edit menu puts it on one. Deleting a list never deletes a book.
 */
import { ulid } from 'ulid';
import { create } from 'zustand';

import {
  addToList,
  createList,
  deleteList,
  dropFromList,
  listLists,
  listMembers,
  renameList,
} from '../data/lists';
import { cleanListName } from '../domain/lists';
import type { BookList } from '../domain/lists';
import { useIdentity } from './identity';
import { services } from './services';

const warn = (error: unknown) => console.warn('[lists]', error);
const db = () => services().db;

interface ListsState {
  lists: BookList[];
  /** Each list's book ids, newest added first. */
  members: Record<string, string[]>;
  loaded: boolean;
  refresh(): Promise<void>;
  /** A new list, last; null when the name is empty or too long. Returns its id. */
  create(name: string): Promise<string | null>;
  rename(id: string, name: string): Promise<boolean>;
  remove(id: string): Promise<void>;
  add(listId: string, bookId: string): Promise<void>;
  drop(listId: string, bookId: string): Promise<void>;
  reset(): void;
}

const EMPTY = { lists: [], members: {}, loaded: false };

export const useLists = create<ListsState>()((set, get) => ({
  ...EMPTY,

  async refresh() {
    const database = await db();
    const [lists, members] = await Promise.all([
      listLists(database),
      listMembers(database),
    ]);
    set({ lists, members, loaded: true });
  },

  async create(name) {
    const clean = cleanListName(name);
    if (!clean) return null;
    const id = ulid(Date.now(), Math.random);
    await createList(await db(), { id, name: clean, createdAt: Date.now() });
    await get().refresh();
    return id;
  },

  async rename(id, name) {
    const clean = cleanListName(name);
    if (!clean) return false;
    await renameList(await db(), id, clean);
    await get().refresh();
    return true;
  },

  async remove(id) {
    await deleteList(await db(), id);
    await get().refresh();
  },

  async add(listId, bookId) {
    await addToList(await db(), listId, bookId, Date.now());
    await get().refresh();
  },

  async drop(listId, bookId) {
    await dropFromList(await db(), listId, bookId);
    await get().refresh();
  },

  reset() {
    set(EMPTY);
  },
}));

/** Loads the lists once the phone is set up, and forgets them on Reset. Call once. */
export function attachLists(): void {
  useLists.getState().refresh().catch(warn);
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'ready' && previous.phase !== 'ready')
      useLists.getState().refresh().catch(warn);
    if (state.phase === 'onboarding' && previous.phase !== 'onboarding')
      useLists.getState().reset();
  });
}
