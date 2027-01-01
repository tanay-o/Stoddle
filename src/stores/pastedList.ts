// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Paste a list (1.1; as the reader types since 1.2): looks each book up on Open Library, through the
 * same lookups the rest of the app uses, while more are entered, and keeps the reader's answers until
 * they are added. Books with an ISBN are asked about together, the others one at a time, in order.
 * Call `find` only once the reader has agreed. Nothing is saved before Add, and the list is kept when
 * its page is left.
 */
import { create } from 'zustand';

import { bookLookup, toLookupError } from '../data/bookLookup';
import type { LookupError } from '../data/bookLookup';
import type { FoundBook } from '../domain/bookLookup';
import { coversAllowed } from '../domain/look';
import { bookHere } from '../domain/importCsv';
import type { BookStatus } from '../domain/library';
import {
  booksToAdd,
  copiesToJoin,
  cross,
  isOpen,
  pasteList,
  pickMatch,
  settle,
  sureMatch,
  tell,
  tick,
  toImport,
  withoutAnswer,
} from '../domain/pastedList';
import type { PasteError, PastedBook } from '../domain/pastedList';
import { useAppearance } from './appearance';
import { untilActive } from './backgroundWork';
import { deviceTimeZone } from './device';
import { useIdentity } from './identity';
import { keepFoundCover, useLibrary } from './library';

/** This many books in a row that can't be reached: Open Library is down, and the rest wait. */
const FAILURES_IN_ROW = 3;

interface PastedListState {
  books: PastedBook[];
  /** Covers found, by the book's key, as `data:` URIs. */
  covers: Record<number, string>;
  finding: boolean;
  /** Why the lookups stopped before the end, or null. */
  stopped: LookupError | null;
  /** The reader's answer to the lookup question, asked once a list; null before it. */
  agreed: boolean | null;
  /**
   * Puts what was typed or pasted at the end of the list; nothing is looked up yet. A book already
   * in the list isn't put in twice.
   */
  enter(text: string): PasteError | 'TWICE' | null;
  agree(yes: boolean): void;
  /** Looks up every book still waiting, and those entered meanwhile. */
  find(): Promise<void>;
  /** Leaves the books not looked up as typed. */
  skip(): void;
  /** The match shown is the book, or isn't: then the next one is shown. */
  answer(key: number, right: boolean): void;
  /** The author, or an ISBN's title, as the last resort. It waits to be looked up. */
  tell(key: number, words: string): void;
  /** The books never looked up wait for it again. */
  unskip(): void;
  setStatus(key: number, status: BookStatus): void;
  choose(key: number, match: FoundBook | null): void;
  setOut(key: number, out: boolean): void;
  /** Joins a book with the copy of it on the shelf when the list is added, or takes that back. */
  setJoins(key: number, joins: boolean): void;
  /** Saves the books and their covers; how many were added, and how many joined. */
  add(): Promise<{ added: number; joined: number }>;
  /** The reader left: lookups under way stop, and the list stays. */
  leave(): void;
  /** An empty list: it was added, or Reset this phone. */
  clear(): void;
}

/** Changes with every run of lookups, so an answer for an old one is dropped. */
let run = 0;

export const usePastedList = create<PastedListState>()((set, get) => {
  const change = (key: number, to: (book: PastedBook) => PastedBook) =>
    set(state => ({
      books: state.books.map(book => (book.key === key ? to(book) : book)),
    }));

  const dropCover = (key: number) =>
    set(state => {
      const covers = { ...state.covers };
      delete covers[key];
      return { covers };
    });

  /** Shows a book's cover once it has come; without one, the cover run looks again later. */
  function getCover(key: number, mine: number): void {
    const match = get().books.find(b => b.key === key)?.match;
    const coverId = match?.coverId;
    const coverHash = match?.coverHash;
    if (!coverId && !coverHash) return;
    const coming = coverId
      ? bookLookup().cover(coverId)
      : bookLookup().elsewhereCover(coverHash!);
    coming
      .then(image => {
        const book = get().books.find(b => b.key === key);
        // Not if another match was chosen meanwhile.
        if (image && run === mine && book?.match === match)
          set(state => ({ covers: { ...state.covers, [key]: image } }));
      })
      .catch(error => console.warn('[paste]', error));
  }

  function settleWith(
    book: PastedBook,
    hits: readonly FoundBook[],
    mine: number,
    asked?: { title: string; author: string },
  ): void {
    const library = useLibrary.getState().books;
    // The shelf may have been chosen while it was looked up.
    change(book.key, now => settle(now, hits, library, asked));
    getCover(book.key, mine);
  }

  async function search(book: PastedBook, mine: number): Promise<void> {
    const { title, author } = book.typed;
    const hits = await bookLookup().search(title, author);
    if (run !== mine) return;
    // "Dune, Frank Herbert": a comma is part of the title first, then what divides the two.
    const comma = title.lastIndexOf(', ');
    if (author === '' && comma > 0 && !sureMatch(hits, title, '')) {
      const split = {
        title: title.slice(0, comma),
        author: title.slice(comma + 2),
      };
      const again = await bookLookup().search(split.title, split.author);
      if (run !== mine) return;
      if (again.length > 0) return settleWith(book, again, mine, split);
    }
    settleWith(book, hits, mine);
  }

  async function lookUp(mine: number): Promise<LookupError | null> {
    const waiting = () => get().books.filter(b => b.state === 'waiting');
    const allowed = () => coversAllowed(useAppearance.getState().internet);
    let failed = 0;
    // The list may grow meanwhile, so what waits is read again after each answer.
    for (;;) {
      await untilActive();
      if (run !== mine || !allowed()) return null;
      const withIsbn = waiting().filter(b => b.typed.isbn && !b.told);
      if (withIsbn.length > 0) {
        try {
          const found = await bookLookup().findMany(
            withIsbn.map(b => b.typed.isbn!),
          );
          if (run !== mine) return null;
          for (const book of withIsbn) {
            const hit = found[book.typed.isbn!];
            settleWith(book, hit ? [hit] : [], mine);
          }
        } catch (error) {
          return toLookupError(error);
        }
        continue;
      }
      const book = waiting()[0];
      if (!book) return null;
      try {
        await search(book, mine);
        failed = 0;
      } catch (error) {
        const failure = toLookupError(error);
        if (
          failure.kind === 'busy' ||
          failure.kind === 'offline' ||
          ++failed >= FAILURES_IN_ROW
        )
          return failure;
        change(book.key, withoutAnswer);
      }
    }
  }

  return {
    books: [],
    covers: {},
    finding: false,
    stopped: null,
    agreed: null,

    enter(text) {
      const { books } = get();
      const pasted = pasteList(
        text,
        useLibrary.getState().books,
        deviceTimeZone(),
        Date.now(),
        (books[books.length - 1]?.key ?? -1) + 1,
      );
      if (!pasted.ok) return pasted.error;
      const held = new Set(
        books.filter(book => !book.out).map(book => book.typed.importKey),
      );
      const fresh = pasted.books.filter(b => !held.has(b.typed.importKey));
      if (fresh.length === 0) return 'TWICE';
      set({ books: [...books, ...fresh] });
      return null;
    },

    agree: yes => set({ agreed: yes }),

    answer(key, right) {
      change(key, book =>
        right ? tick(book) : cross(book, useLibrary.getState().books),
      );
      if (right) return;
      dropCover(key);
      getCover(key, run);
    },

    tell(key, words) {
      change(key, book => tell(book, words));
      dropCover(key);
    },

    async find() {
      // The run under way takes them up.
      if (get().finding) return;
      const mine = ++run;
      set({ finding: true, stopped: null });
      const stopped = await lookUp(mine);
      if (run !== mine) return;
      set(state => ({
        books: state.books.map(withoutAnswer),
        finding: false,
        stopped,
      }));
    },

    skip: () => set(state => ({ books: state.books.map(withoutAnswer) })),

    unskip: () =>
      set(state => ({
        books: state.books.map(book =>
          book.state === 'typed' && book.unasked
            ? { ...book, state: 'waiting' }
            : book,
        ),
      })),

    setStatus: (key, status) => change(key, book => ({ ...book, status })),

    choose(key, match) {
      dropCover(key);
      change(key, book => pickMatch(book, match, useLibrary.getState().books));
      getCover(key, run);
    },

    setJoins: (key, joins) => change(key, book => ({ ...book, joins })),

    setOut: (key, out) => change(key, book => ({ ...book, out })),

    async add() {
      const { books, covers } = get();
      // First, and harmless twice: if adding fails, the list can be added again.
      const joining = copiesToJoin(books);
      if (joining.length > 0) await useLibrary.getState().joinEditions(joining);
      const { added } = await useLibrary
        .getState()
        .importBooks(booksToAdd(books));
      for (const book of books) {
        const image = covers[book.key];
        if (!image || book.out || book.state === 'here' || isOpen(book))
          continue;
        const saved = bookHere(useLibrary.getState().books, toImport(book));
        // The book is saved: a cover that isn't is looked for again like any other.
        if (saved)
          await keepFoundCover(saved.id, image).catch(error =>
            console.warn('[paste]', error),
          );
      }
      get().clear();
      return { added, joined: joining.length };
    },

    leave() {
      run++;
      set({ finding: false });
    },

    clear() {
      run++;
      set({
        books: [],
        covers: {},
        finding: false,
        stopped: null,
        agreed: null,
      });
    },
  };
});

/** Reset this phone empties the list too. */
export function attachPastedList(): void {
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'onboarding' && previous.phase !== 'onboarding')
      usePastedList.getState().clear();
  });
}
