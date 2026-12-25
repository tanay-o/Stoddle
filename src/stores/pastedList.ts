// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Paste a list (1.1): looks each pasted book up on Open Library, through the same lookups the rest
 * of the app uses, and keeps the reader's shelf for each until they are added. Books with an ISBN
 * are asked about together, the others one at a time, in order. Call `find` only once the reader
 * has agreed. Nothing is saved before Add.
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
  pasteList,
  pickMatch,
  settle,
  toImport,
  withoutAnswer,
} from '../domain/pastedList';
import type { PasteError, PastedBook } from '../domain/pastedList';
import { useAppearance } from './appearance';
import { untilActive } from './backgroundWork';
import { deviceTimeZone } from './device';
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
  /** Reads the text; nothing is looked up yet. */
  read(text: string): PasteError | null;
  /** Looks up every book still waiting. */
  find(): Promise<void>;
  /** Leaves the books not looked up as typed. */
  skip(): void;
  /** Looks up again the books a failure left as typed. */
  retry(): Promise<void>;
  setStatus(key: number, status: BookStatus): void;
  choose(key: number, match: FoundBook | null): void;
  setOut(key: number, out: boolean): void;
  /** Joins a book with the copy of it on the shelf when the list is added, or takes that back. */
  setJoins(key: number, joins: boolean): void;
  /** Saves the books and their covers; how many were added, and how many joined. */
  add(): Promise<{ added: number; joined: number }>;
  /** The reader left: lookups under way stop. */
  leave(): void;
}

/** Changes with every list, so a lookup for an old one is dropped. */
let run = 0;

export const usePastedList = create<PastedListState>()((set, get) => {
  const change = (key: number, to: (book: PastedBook) => PastedBook) =>
    set(state => ({
      books: state.books.map(book => (book.key === key ? to(book) : book)),
    }));

  /** Shows a book's cover once it has come; without one, the cover run looks again later. */
  function getCover(key: number, mine: number): void {
    const coverId = get().books.find(b => b.key === key)?.match?.coverId;
    if (!coverId) return;
    bookLookup()
      .cover(coverId)
      .then(image => {
        const book = get().books.find(b => b.key === key);
        // Not if another match was chosen meanwhile.
        if (image && run === mine && book?.match?.coverId === coverId)
          set(state => ({ covers: { ...state.covers, [key]: image } }));
      })
      .catch(error => console.warn('[paste]', error));
  }

  function answer(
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
    answer(book, hits, mine);
    // "Dune, Frank Herbert": a comma is part of the title first, then what divides the two.
    const comma = title.lastIndexOf(', ');
    if (
      author !== '' ||
      comma <= 0 ||
      get().books.find(b => b.key === book.key)?.state !== 'notFound'
    )
      return;
    const split = {
      title: title.slice(0, comma),
      author: title.slice(comma + 2),
    };
    const again = await bookLookup().search(split.title, split.author);
    if (run === mine && again.length > 0) answer(book, again, mine, split);
  }

  async function lookUp(mine: number): Promise<LookupError | null> {
    const waiting = () => get().books.filter(b => b.state === 'waiting');
    const allowed = () => coversAllowed(useAppearance.getState().internet);
    const withIsbn = waiting().filter(b => b.typed.isbn);
    if (withIsbn.length > 0) {
      await untilActive();
      try {
        const found = await bookLookup().findMany(
          withIsbn.map(b => b.typed.isbn!),
        );
        if (run !== mine) return null;
        for (const book of withIsbn) {
          const hit = found[book.typed.isbn!];
          answer(book, hit ? [hit] : [], mine);
        }
      } catch (error) {
        return toLookupError(error);
      }
    }
    let failed = 0;
    for (const book of waiting()) {
      await untilActive();
      if (run !== mine || !allowed()) return null;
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
      if (run !== mine) return null;
    }
    return null;
  }

  return {
    books: [],
    covers: {},
    finding: false,
    stopped: null,

    read(text) {
      const pasted = pasteList(
        text,
        useLibrary.getState().books,
        deviceTimeZone(),
        Date.now(),
      );
      if (!pasted.ok) return pasted.error;
      run++;
      set({ books: pasted.books, covers: {}, finding: false, stopped: null });
      return null;
    },

    async find() {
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

    async retry() {
      set(state => ({
        books: state.books.map(book =>
          book.state === 'typed' && book.matches.length === 0
            ? { ...book, state: 'waiting' }
            : book,
        ),
      }));
      await get().find();
    },

    setStatus: (key, status) => change(key, book => ({ ...book, status })),

    choose(key, match) {
      set(state => {
        const covers = { ...state.covers };
        delete covers[key];
        return { covers };
      });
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
        if (!image || book.out || book.state === 'here') continue;
        const saved = bookHere(useLibrary.getState().books, toImport(book));
        // The book is saved: a cover that isn't is looked for again like any other.
        if (saved)
          await keepFoundCover(saved.id, image).catch(error =>
            console.warn('[paste]', error),
          );
      }
      return { added, joined: joining.length };
    },

    leave() {
      run++;
      set({ finding: false });
    },
  };
});
