// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Chooses files and says what is in them: books to add, or a Stoddle export to bring back. Shared by
 * Import your books and setup. The files are read on this phone and nothing is saved here.
 */
import { pickImportFiles } from '../../data/pickCsv';
import { looksLikeAppExport } from '../../domain/exportData';
import type { RestorePlan } from '../../domain/exportData';
import { readImportFiles } from '../../domain/importAny';
import type { Found } from '../../domain/importAny';
import { planImport } from '../../domain/importCsv';
import type {
  BookFill,
  ImportSource,
  ImportedBook,
} from '../../domain/importCsv';
import { deviceTimeZone } from '../../stores/device';
import { planRestoreFrom } from '../../stores/exportData';
import { importContext, useLibrary } from '../../stores/library';
import { RESTORE_ERRORS } from './RestorePreview';

export interface PickedBooks {
  kind: 'preview';
  /** Goodreads or StoryGraph, else `files` with how many were picked. */
  source: ImportSource | 'files';
  files: number;
  found: Found;
  /** Every book in the files: the store plans them again when the import runs. */
  books: ImportedBook[];
  add: ImportedBook[];
  already: number;
  /** Books already here that gain what they lack (2026-12-16). */
  fills: BookFill[];
}

/** `text` is the file, to plan again when another profile is chosen as main. */
export interface PickedExport {
  kind: 'restore';
  plan: RestorePlan;
  text: string;
}

export type Picked =
  | PickedBooks
  | PickedExport
  | { kind: 'error'; error: string };

const UNREADABLE =
  "Stoddle can't read this kind of file. Save it as a CSV or a text file, then choose it again.";

const wrong = (error: string): Picked => ({ kind: 'error', error });

/** Null when the reader closes the picker. */
export async function pickBooks(): Promise<Picked | null> {
  try {
    const files = await pickImportFiles();
    if (files === null) return null;
    const app = files.find(
      file => 'text' in file && looksLikeAppExport(file.text),
    );
    if (app && 'text' in app) {
      if (files.length > 1)
        return wrong('Choose a Stoddle export by itself, without other files.');
      const planned = await planRestoreFrom(app.text);
      return planned.ok
        ? { kind: 'restore', plan: planned.plan, text: app.text }
        : wrong(RESTORE_ERRORS[planned.error]);
    }
    const read = readImportFiles(files, deviceTimeZone(), Date.now());
    const picked = new Set(files.map(file => file.name)).size;
    if (!read.ok)
      return wrong(
        read.error === 'UNREADABLE'
          ? UNREADABLE
          : picked > 1
          ? 'There are no books in those files.'
          : 'There are no books in that file.',
      );
    const library = useLibrary.getState();
    const plan = planImport(library.books, read.books, importContext(library));
    return {
      kind: 'preview',
      source: read.source,
      files: picked,
      found: read.found,
      books: read.books,
      ...plan,
    };
  } catch {
    return wrong("Stoddle couldn't read that file.");
  }
}
