// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The phone's own dictionary, and a web search the reader asks for (0.13.0). iOS shows Apple's
 * dictionary inside the app, offline; Android hands the word to a dictionary app on the phone.
 * Search web opens the Safari app on iOS (2026-12-14: no browsing inside Stoddle) and the browser on
 * Android: the browser goes online, the app sends nothing.
 */
import { Linking, NativeModules, Platform } from 'react-native';

import { searchUrl } from '../domain/words';

interface DictionaryModule {
  hasDefinition(term: string): Promise<boolean>;
  define(term: string): Promise<boolean>;
  openWeb(url: string): Promise<boolean>;
}

const native = NativeModules.RCDictionary as DictionaryModule | undefined;

/** Whether the phone can define `term` (false without the native module, as in tests). */
export async function canDefine(term: string): Promise<boolean> {
  if (!native || term.trim() === '') return false;
  try {
    return await native.hasDefinition(term.trim());
  } catch {
    return false;
  }
}

/** Opens the phone's dictionary at `term`; false when it couldn't. */
export async function define(term: string): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.define(term.trim());
  } catch {
    return false;
  }
}

/** Opens a web search for `term`'s meaning. */
export async function searchWeb(term: string): Promise<void> {
  const url = searchUrl(term);
  if (Platform.OS === 'ios') {
    await Linking.openURL(url);
    return;
  }
  if (native && (await native.openWeb(url).catch(() => false))) return;
  await Linking.openURL(url);
}
