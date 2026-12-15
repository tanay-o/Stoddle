// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Picking files to import with the system's file picker: any file, one or several (2026-12-15),
 * a Goodreads or StoryGraph CSV, a Stoddle export, a spreadsheet, JSON, a list. Each is copied
 * into the app's caches, which cloud backups leave out, and read there; nothing is sent.
 */
import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
  types,
} from '@react-native-documents/picker';

import type { ImportFile } from '../domain/importAny';
import { importFileFromBytes } from './readImportFile';

/** The picked files' uris and names, or null if the picker was cancelled. */
async function pickFiles(several: boolean) {
  try {
    return await pick({ type: [types.allFiles], allowMultiSelection: several });
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED)
      return null;
    throw error;
  }
}

/** One picked file's bytes, read from its copy in the caches. */
async function bytesOf(uri: string, name: string): Promise<Uint8Array> {
  const [copy] = await keepLocalCopy({
    files: [{ uri, fileName: name }],
    destination: 'cachesDirectory',
  });
  if (copy.status !== 'success') throw new Error(copy.copyError);
  const response = await fetch(copy.localUri);
  return new Uint8Array(await response.arrayBuffer());
}

/** The picked files, read, or null if the picker was cancelled. Throws if one can't be read. */
export async function pickImportFiles(): Promise<ImportFile[] | null> {
  const picked = await pickFiles(true);
  if (picked === null) return null;
  const files: ImportFile[] = [];
  for (const [index, file] of picked.entries()) {
    const name = file.name ?? `file ${index + 1}`;
    files.push(...importFileFromBytes(name, await bytesOf(file.uri, name)));
  }
  return files;
}

/**
 * One picked file's text, for restoring a Stoddle export at onboarding, or null if the picker
 * was cancelled. A file that isn't text reads as empty, which isn't an export.
 */
export async function pickImportText(): Promise<string | null> {
  const picked = await pickFiles(false);
  if (picked === null || picked.length === 0) return null;
  const name = picked[0].name ?? 'export';
  const [file] = importFileFromBytes(name, await bytesOf(picked[0].uri, name));
  return file && 'text' in file ? file.text : '';
}
