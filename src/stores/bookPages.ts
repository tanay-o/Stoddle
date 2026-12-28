// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pages of your own copies (1.2, F24). They can hold photos, so a book's are read when its copy
 * is on the screen rather than all of them at launch.
 */
import { useEffect } from 'react';
import { ulid } from 'ulid';
import { create } from 'zustand';

import {
  changePage,
  deletePage,
  finishPage,
  movePage,
  pagesOfBook,
  putPage,
  stuckByBook,
} from '../data/bookPages';
import type { Changeable, PageStuck } from '../data/bookPages';
import { LONGEST_TEXT, inBookOrder } from '../domain/bookPages';
import type { OwnPage } from '../domain/bookPages';
import { kvGet, kvSet } from '../data/kv';
import { services } from './services';

const db = () => services().db;

export type NewPage = Pick<OwnPage, 'page' | 'kind'> &
  Partial<Pick<OwnPage, Changeable | 'photo' | 'draft'>>;

interface BookPagesState {
  /** The pages read so far, by book id, each book's in its order. */
  pages: Record<string, OwnPage[]>;
  load(bookId: string): Promise<void>;
  /** What is stuck on the pages of each owned book: the tabs of the closed ones. */
  stuck: Record<string, { worn: boolean; pages: PageStuck[] }>;
  loadStuck(): Promise<void>;
  /** Adds a page and returns it. */
  add(bookId: string, page: NewPage): Promise<OwnPage>;
  /** Keeps what was changed on a page. It shows at once, and is saved after. */
  change(page: OwnPage, to: Partial<Pick<OwnPage, Changeable>>): Promise<void>;
  /** Changes where a page goes in the book. */
  move(page: OwnPage, to: number): Promise<void>;
  /** Puts a draft in the book. */
  finish(page: OwnPage): Promise<void>;
  remove(page: OwnPage): Promise<void>;
  /** Puts a removed page back as it was. */
  putBack(page: OwnPage): Promise<void>;
}

/** Writes go one after the other, so a slow one never lands over a newer. */
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work);
  last = next.catch(() => {});
  return next;
}

export const useBookPages = create<BookPagesState>()((set, get) => {
  const show = (bookId: string, change: (pages: OwnPage[]) => OwnPage[]) =>
    set(state => ({
      pages: {
        ...state.pages,
        [bookId]: inBookOrder(change(state.pages[bookId] ?? [])),
      },
    }));
  return {
    pages: {},
    stuck: {},

    loadStuck: () =>
      inTurn(async () => {
        const stuck = await stuckByBook(await db());
        // The same as before draws nothing again.
        if (JSON.stringify(stuck) !== JSON.stringify(get().stuck))
          set({ stuck });
      }),

    load: bookId =>
      inTurn(async () => {
        const pages = await pagesOfBook(await db(), bookId);
        set(state => ({ pages: { ...state.pages, [bookId]: pages } }));
      }),

    async add(bookId, page) {
      const now = Date.now();
      const added: OwnPage = {
        id: ulid(now, Math.random),
        bookId,
        page: page.page,
        kind: page.kind,
        text: (page.text ?? '').slice(0, LONGEST_TEXT),
        marks: page.marks ?? [],
        stuck: page.stuck ?? [],
        drawing: page.drawing ?? [],
        photo: page.photo ?? null,
        ...(page.draft ? { draft: true } : {}),
        createdAt: now,
        updatedAt: now,
      };
      await inTurn(async () => putPage(await db(), added));
      await get().load(bookId);
      await get().loadStuck();
      return added;
    },

    async change({ id, bookId }, to) {
      const now = Date.now();
      let next: OwnPage | undefined;
      show(bookId, pages =>
        pages.map(page => {
          if (page.id !== id) return page;
          next = { ...page, ...to, updatedAt: now };
          return next;
        }),
      );
      const changed = next;
      if (changed)
        await inTurn(async () => changePage(await db(), id, changed, now));
      if (to.stuck) await get().loadStuck();
    },

    async move({ id, bookId }, to) {
      const now = Date.now();
      show(bookId, pages =>
        pages.map(page =>
          page.id === id ? { ...page, page: to, updatedAt: now } : page,
        ),
      );
      await inTurn(async () => movePage(await db(), id, to, now));
      await get().loadStuck();
    },

    async finish({ id, bookId }) {
      await inTurn(async () => finishPage(await db(), id));
      await get().load(bookId);
    },

    async remove({ id, bookId }) {
      await inTurn(async () => deletePage(await db(), id));
      show(bookId, pages => pages.filter(page => page.id !== id));
      await get().loadStuck();
    },

    async putBack(page) {
      await inTurn(async () => putPage(await db(), page));
      await get().load(page.bookId);
      await get().loadStuck();
    },
  };
});

/** That a thing stuck on a page can be moved, said once on this phone (1.2). */
export const KV_DRAG_TOLD = 'pages.drag_told';

/** Whether to say it now: true only the first time. */
export async function dragIsNews(): Promise<boolean> {
  const at = await db();
  if ((await kvGet(at, KV_DRAG_TOLD)) !== null) return false;
  await kvSet(at, KV_DRAG_TOLD, '1');
  return true;
}

const NONE: readonly OwnPage[] = [];

/** A book's own pages, read when it is first shown. */
export function useOwnPages(bookId: string): readonly OwnPage[] {
  const pages = useBookPages(state => state.pages[bookId]);
  useEffect(() => {
    useBookPages
      .getState()
      .load(bookId)
      .catch(error => console.warn('[bookPages]', error));
  }, [bookId]);
  return pages ?? NONE;
}
