// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Writing an export (0.16.0) to a file in the app's caches, which backups leave out, so the
 * system's Save dialog can copy it where the reader picks. Nothing is sent.
 */
import { NativeModules } from 'react-native';

interface ExportFileModule {
  writeCacheFile(name: string, text: string): Promise<string>;
  clearCacheFiles(): Promise<void>;
}

const native = () => NativeModules.RCExportFile as ExportFileModule | undefined;

/** The file's `file://` URI. Throws when the file can't be written. */
export async function writeCacheFile(
  name: string,
  text: string,
): Promise<string> {
  const module = native();
  if (!module) throw new Error('Export is not available in this build.');
  return module.writeCacheFile(name, text);
}

/** Removes every export file left in the caches. */
export async function clearCacheFiles(): Promise<void> {
  try {
    await native()?.clearCacheFiles();
  } catch {
    // Left for the system to clear with the rest of the caches.
  }
}
