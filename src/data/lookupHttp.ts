// SPDX-License-Identifier: AGPL-3.0-or-later
/** What every internet lookup shares: how the app names itself, and an answer's bytes as a picture. */
import { version as APP_VERSION } from '../../package.json';
import { REPORT_EMAIL, SOURCE_URL } from '../config';
import { openLibraryUserAgent } from '../domain/bookLookup';

/** Stoddle, its version and how to reach its maker (2026-12-16). Nothing about the reader. */
export const USER_AGENT = openLibraryUserAgent(
  APP_VERSION,
  SOURCE_URL,
  REPORT_EMAIL,
);

export function dataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Unreadable cover'));
    reader.onerror = () => reject(new Error('Unreadable cover'));
    reader.readAsDataURL(blob);
  });
}
