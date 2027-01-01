// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reads the text of a photographed page (1.1, F12), on the phone: Apple's Vision on iPhone,
 * PaddleOCR's models on Android (`modules/page-text`). The photo is written to the module's own
 * cache folder and deleted as soon as it is read, also when reading fails. Nothing is sent.
 */
import { NativeModules } from 'react-native';

import { aimedAt, inReadingOrder, pagesOf } from '../domain/pageText';
import type { PageLine } from '../domain/pageText';

interface PageTextModule {
  /** Empties the folder and gives the path for the next photo. */
  prepare(): Promise<string>;
  /** Reads the photo at `path`, then deletes it. */
  read(path: string): Promise<PageLine[]>;
}

const native = NativeModules.RCPageText as PageTextModule | undefined;

/** Where to save the next photo; null when this build can't read pages. */
export async function photoPath(): Promise<string | null> {
  try {
    return (await native?.prepare()) ?? null;
  } catch {
    return null;
  }
}

/** What one photo holds: a page or two, left first, each with its lines from the top down. */
export interface ReadPages {
  pages: PageLine[][];
  /** The page the photo was aimed at. */
  aimed: number;
}

/** The lines in the photo at `path`, as they came. Rejects when it couldn't be read. */
export async function readLines(path: string): Promise<PageLine[] | null> {
  return (await native?.read(path)) ?? null;
}

/** The page or pages in the photo. Null when it couldn't be read at all. */
export async function readPage(path: string): Promise<ReadPages | null> {
  try {
    const lines = await readLines(path);
    if (!lines) return null;
    const pages = pagesOf(lines).map(inReadingOrder);
    return { pages, aimed: aimedAt(pages) };
  } catch {
    return null;
  }
}
