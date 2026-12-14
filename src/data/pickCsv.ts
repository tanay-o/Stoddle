// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Picking an export to import, a Goodreads or StoryGraph CSV file or a Stoddle export
 * (JSON, 0.16.0), with the system's file picker, and reading its text. The file is
 * copied into the app's caches, which cloud backups leave out, and read there; nothing is sent.
 */
import {
  errorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
  types,
} from '@react-native-documents/picker';

/** The picked file's text, or null if the picker was cancelled. Throws if it can't be read. */
export async function pickImportText(): Promise<string | null> {
  let picked;
  try {
    [picked] = await pick({ type: [types.csv, types.plainText, types.json] });
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED)
      return null;
    throw error;
  }
  const [copy] = await keepLocalCopy({
    files: [{ uri: picked.uri, fileName: picked.name ?? 'export' }],
    destination: 'cachesDirectory',
  });
  if (copy.status !== 'success') throw new Error(copy.copyError);
  const response = await fetch(copy.localUri);
  return response.text();
}
