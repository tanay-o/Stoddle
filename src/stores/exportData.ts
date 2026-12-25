// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Export your data and restore a Stoddle export (0.16.0). The export is saved where the
 * reader picks in the system's Save dialog; a restore adds what the phone lacks and never
 * overwrites (see `domain/exportData.ts`), then every store reloads.
 */
import { getVersion } from 'react-native-device-info';

import {
  applyRestore,
  gatherExport,
  readPhoneState,
  saveExportFile,
} from '../data/exportData';
import {
  EXPORT_MIME,
  exportFileName,
  planRestore,
  readAppExport,
  toExportText,
  withoutPicks,
} from '../domain/exportData';
import type {
  AppExportError,
  ExportFormat,
  RestorePlan,
} from '../domain/exportData';
import { useBloom } from './bloom';
import { syncBook, useLibrary } from './library';
import { useLists } from './lists';
import { useLoans } from './loans';
import { useProfiles } from './profiles';
import { services } from './services';
import { deviceTimeZone } from './stats';
import { useUnlocks } from './unlocks';
import { useQuotes } from './quotes';
import { useWords } from './words';

const db = () => services().db;

/** The words of an export, and what its file is called. */
async function makeExport(
  format: ExportFormat,
  profileIds: string[],
): Promise<{ name: string; text: string }> {
  const now = Date.now();
  const timeZone = deviceTimeZone();
  const input = withoutPicks(await gatherExport(await db(), profileIds));
  return {
    name: exportFileName(format, now, timeZone),
    text: toExportText(format, input, now, timeZone, getVersion()),
  };
}

/**
 * Saves a Stoddle export with every profile, for Start over, and hands back its words so they can be
 * brought back without looking for the file. Null when the reader closes the Save dialog. A file
 * that couldn't be restored is never saved: it throws.
 */
export async function saveWholeCopy(): Promise<string | null> {
  const { name, text } = await makeExport(
    'stoddle',
    useProfiles.getState().profiles.map(p => p.id),
  );
  const read = readAppExport(text);
  if (!read.ok) throw new Error(`The copy can't be read back: ${read.error}`);
  const saved = await saveExportFile(name, text, EXPORT_MIME.stoddle);
  return saved === 'saved' ? text : null;
}

/** Builds the file and opens the Save dialog. */
export async function exportData(
  format: ExportFormat,
  profileIds: string[],
): Promise<'saved' | 'cancelled'> {
  const { name, text } = await makeExport(format, profileIds);
  return saveExportFile(name, text, EXPORT_MIME[format]);
}

/**
 * What restoring a Stoddle export would add, or why it can't be read. `mainId` is the
 * profile the reader chose as the main one.
 */
export async function planRestoreFrom(
  text: string,
  mainId?: string,
): Promise<
  { ok: true; plan: RestorePlan } | { ok: false; error: AppExportError }
> {
  const read = readAppExport(text);
  if (!read.ok) return read;
  return {
    ok: true,
    plan: planRestore(await readPhoneState(await db()), read.data, mainId),
  };
}

/** Writes the restore, then reloads the library, lists, words, quotes, covers, Bloom and profiles. */
export async function restore(plan: RestorePlan): Promise<void> {
  await applyRestore(await db(), plan);
  await Promise.all([
    useLibrary.getState().refresh(),
    useLists.getState().refresh(),
    useWords.getState().load(),
    useQuotes.getState().load(),
    useUnlocks.getState().refresh(),
    useBloom.getState().refresh(),
    useProfiles.getState().load(),
    useLoans.getState().load(),
  ]);
  // A book already in a circle sends the circle its restored sessions, without their notes.
  const merged = new Set(
    plan.sessions
      .map(s => s.bookId)
      .filter(id => !plan.newBooks.some(b => b.id === id)),
  );
  for (const id of merged)
    await syncBook(id).catch(error => console.warn('[restore]', error));
}
