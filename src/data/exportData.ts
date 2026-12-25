// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Export your data (0.16.0): reads everything an export holds from SQLite, saves the file through
 * the system's Save dialog, and writes a planned restore in one transaction. Nothing is sent; the
 * file goes only where the reader saves it.
 */
import {
  errorCodes,
  isErrorWithCode,
  saveDocuments,
} from '@react-native-documents/picker';

import type {
  ExportInput,
  ListPlace,
  PhoneState,
  RestorePlan,
} from '../domain/exportData';
import { parseMoreGoals } from '../domain/goals';
import { pageCameBack, waitingPages } from '../domain/loanFiles';
import { clearCacheFiles, writeCacheFile } from '../native/exportFile';
import { listBloom } from './bloom';
import { listCopies, putCopy } from './bookCopies';
import { listPages, putPage } from './bookPages';
import { listPicks, putPick } from './bookPicks';
import { kvGet, kvSet } from './kv';
import { filesIn } from './loanFiles';
import {
  insertBook,
  insertRead,
  listBooks,
  listCovers,
  listDetails,
  listReads,
  listSessions,
  putCover,
  putLentCover,
  putDetails,
  putSession,
  setOwned,
  updateBook,
} from './library';
import { listLists } from './lists';
import {
  circlesWithProfile,
  insertProfile,
  listProfiles,
  setActiveProfileId,
  setMainProfile,
} from './profiles';
import type { Db } from './schema';
import { listEditions, listUnlocks } from './unlocks';
import { listLoans, upsertLoan } from './loans';
import { listQuotes, saveQuote } from './quotes';
import { listWords, saveWord } from './words';

/** The same key as the library store's yearly goal. */
const KV_READING_GOAL = 'reading.goal';
/** The same key as the store's other goals. */
const KV_READING_GOALS = 'reading.goals';

async function listPlaces(db: Db): Promise<ListPlace[]> {
  const { rows } = await db.execute(
    'SELECT list_id, book_id, added_at FROM list_books',
  );
  return rows.map(row => ({
    listId: String(row.list_id),
    bookId: String(row.book_id),
    addedAt: Number(row.added_at),
  }));
}

async function readingGoal(db: Db): Promise<number | null> {
  const goal = Number(await kvGet(db, KV_READING_GOAL));
  return Number.isInteger(goal) && goal > 0 ? goal : null;
}

/** Everything an export holds, with only the picked profiles. */
export async function gatherExport(
  db: Db,
  profileIds: string[],
): Promise<ExportInput> {
  const [
    books,
    reads,
    sessions,
    lists,
    places,
    words,
    covers,
    details,
    editions,
    unlocks,
    bloom,
    goal,
    profiles,
  ] = await Promise.all([
    listBooks(db),
    listReads(db),
    listSessions(db),
    listLists(db),
    listPlaces(db),
    listWords(db),
    listCovers(db),
    listDetails(db),
    listEditions(db),
    listUnlocks(db),
    listBloom(db),
    readingGoal(db),
    listProfiles(db),
  ]);
  const loans = await listLoans(db);
  const quotes = await listQuotes(db);
  const copies = await listCopies(db);
  const pages = await listPages(db);
  // A page that came back and still waits for a yes goes along, so an export never loses one.
  for (const loan of loans)
    if (loan.role === 'lender')
      for (const file of waitingPages(await filesIn(db, loan.id))) {
        const page = pageCameBack(loan, file, loan.closedAt ?? loan.createdAt);
        if (page) pages.push(page);
      }
  const picks = await listPicks(db);
  const picked = new Set(profileIds);
  return {
    books,
    reads,
    sessions,
    lists,
    listPlaces: places,
    words,
    quotes,
    covers,
    copies,
    pages,
    picks,
    details,
    editions,
    unlocks,
    bloom,
    readingGoal: goal,
    readingGoals: parseMoreGoals(await kvGet(db, KV_READING_GOALS)),
    loans,
    profiles: profiles.filter(p => picked.has(p.id)),
  };
}

/** The ids of profiles a circle or a friend sees. */
async function profilesInUse(db: Db, ids: string[]): Promise<Set<string>> {
  const { rows } = await db.execute('SELECT profile_id FROM friends');
  const used = new Set(rows.map(row => String(row.profile_id)));
  for (const [i, id] of ids.entries())
    if ((await circlesWithProfile(db, id, i === 0)).length > 0) used.add(id);
  return used;
}

/** What the phone has, for planning a restore. */
export async function readPhoneState(db: Db): Promise<PhoneState> {
  const input = await gatherExport(db, []);
  const profiles = await listProfiles(db);
  const used = await profilesInUse(
    db,
    profiles.map(p => p.id),
  );
  return {
    books: input.books,
    reads: input.reads,
    sessions: input.sessions,
    lists: input.lists,
    listPlaces: input.listPlaces,
    words: input.words,
    quotes: input.quotes,
    covers: input.covers,
    copies: input.copies,
    pages: input.pages,
    picks: input.picks,
    details: input.details,
    editions: input.editions,
    loans: input.loans,
    unlocks: input.unlocks,
    bloomKeys: input.bloom.map(row => row.key),
    readingGoal: input.readingGoal,
    readingGoals: input.readingGoals,
    profiles: profiles.map(({ id, label, name, handle, colour }) => ({
      id,
      label,
      name,
      handle,
      colour,
      inUse: used.has(id),
    })),
  };
}

/**
 * Opens the Save dialog for the file. "cancelled" when the reader closes it without saving.
 * The temporary copy is removed either way.
 */
export async function saveExportFile(
  name: string,
  text: string,
  mimeType: string,
): Promise<'saved' | 'cancelled'> {
  try {
    const uri = await writeCacheFile(name, text);
    const [result] = await saveDocuments({
      sourceUris: [uri],
      fileName: name,
      mimeType,
      copy: true,
    });
    if (result.error) throw new Error(result.error);
    return 'saved';
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED)
      return 'cancelled';
    throw error;
  } finally {
    await clearCacheFiles();
  }
}

/** Writes a planned restore in one transaction: all of it or none. */
export async function applyRestore(db: Db, plan: RestorePlan): Promise<void> {
  await db.execute('BEGIN');
  try {
    for (const book of plan.newBooks) {
      await insertBook(db, { ...book, owned: book.owned ?? false });
    }
    for (const book of plan.filledBooks) {
      await updateBook(db, book);
      if (book.owned) await setOwned(db, book.id, true);
    }
    for (const { bookId, ...read } of plan.reads)
      await insertRead(db, bookId, read);
    for (const { bookId, notes, ...session } of plan.sessions)
      await putSession(db, bookId, session, notes);
    for (const word of plan.words) await saveWord(db, word);
    for (const quote of plan.quotes) await saveQuote(db, quote);
    for (const loan of plan.loans) await upsertLoan(db, loan);
    // Before the covers: they tell an unlocked edition from the reader's own copy (1.2).
    for (const u of plan.unlocks)
      await db.execute(
        `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [u.bookId, u.coverId, u.tier, u.readNumber, u.unlockedAt, u.image],
      );
    const lent = new Set(plan.newBooks.filter(b => b.lentCover).map(b => b.id));
    for (const [bookId, image] of Object.entries(plan.covers))
      if (lent.has(bookId)) await putLentCover(db, bookId, image);
      else await putCover(db, bookId, image);
    for (const copy of plan.copies) await putCopy(db, copy);
    for (const page of plan.pages) await putPage(db, page);
    for (const pick of plan.picks) await putPick(db, pick);
    for (const [bookId, details] of Object.entries(plan.details))
      await putDetails(db, bookId, details);
    for (const [bookId, editions] of Object.entries(plan.editions))
      for (const [position, e] of editions.entries())
        await db.execute(
          `INSERT OR IGNORE INTO book_editions
             (book_id, edition_key, cover_id, year, position, fetched_at,
              publisher, language, pages, isbn)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            bookId,
            e.editionKey,
            e.coverId,
            e.year,
            position,
            Date.now(),
            e.publisher ?? null,
            e.language ?? null,
            e.pages ?? null,
            e.isbn ?? null,
          ],
        );
    for (const list of plan.newLists)
      await db.execute(
        `INSERT OR IGNORE INTO lists (id, name, created_at, position)
         VALUES (?, ?, ?, (SELECT COALESCE(MAX(position) + 1, 0) FROM lists))`,
        [list.id, list.name, list.createdAt],
      );
    for (const p of plan.listPlaces)
      await db.execute(
        'INSERT OR IGNORE INTO list_books (list_id, book_id, added_at) VALUES (?, ?, ?)',
        [p.listId, p.bookId, p.addedAt],
      );
    for (const r of plan.bloom)
      await db.execute(
        `INSERT OR IGNORE INTO bloom_ledger (key, amount, kind, ref, day, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [r.key, r.amount, r.kind, r.ref, r.day, r.createdAt],
      );
    if (plan.readingGoal !== null)
      await kvSet(db, KV_READING_GOAL, String(plan.readingGoal));
    if (plan.newGoals)
      await kvSet(db, KV_READING_GOALS, JSON.stringify(plan.readingGoals));
    for (const p of plan.patchedProfiles)
      await db.execute(
        'UPDATE profiles SET label = ?, handle = ?, colour = ? WHERE id = ?',
        [p.label, p.handle, p.colour, p.id],
      );
    for (const profile of plan.profiles) await insertProfile(db, profile);
    if (plan.mainChoices.length > 0 && plan.mainId !== null) {
      await setMainProfile(db, plan.mainId);
      await setActiveProfileId(db, plan.mainId);
    }
    await db.execute('COMMIT');
  } catch (error) {
    await db.execute('ROLLBACK');
    throw error;
  }
}
