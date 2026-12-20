// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * After an import (1.1): covers, titles and page counts by themselves, as Internet lookups allows,
 * with the Importing page while Shelf's come in. Covers follow the app's one rule for them; titles
 * and page counts ask first under Ask Each Time.
 */
import { bookLookup } from '../../data/bookLookup';
import { useImporting } from '../../stores/importing';
import { useLibrary } from '../../stores/library';
import {
  confirmLookup,
  detailsConsent,
  offlineText,
  useLookupConsent,
} from '../lookupConsent';

export function useImportCovers() {
  const consent = useLookupConsent();

  /** Null when it started, else why not, or '' when the reader said no. */
  return async function start({
    details,
  }: {
    details: boolean;
  }): Promise<string | null> {
    if (consent.choice === 'never') return '';
    const online = await bookLookup()
      .online()
      .catch(() => false);
    if (!online) return offlineText('later');
    const missing = details ? useLibrary.getState().missingDetails().length : 0;
    if (missing > 0 && !(await confirmLookup(consent, detailsConsent(missing))))
      return '';
    useImporting.getState().begin(missing > 0);
    return null;
  };
}
