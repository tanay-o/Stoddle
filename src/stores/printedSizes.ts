// SPDX-License-Identifier: AGPL-3.0-or-later
/** The printed size of the books on this phone, where a library gave one (2026-12-31). */
import type { PrintedSize } from '../domain/editionFacts';
import { useLibrary } from './library';

export const printedSizeOf = (bookId: string): PrintedSize | null =>
  useLibrary.getState().details[bookId]?.edition?.size ?? null;

export const usePrintedSize = (bookId: string): PrintedSize | null =>
  useLibrary(state => state.details[bookId]?.edition?.size ?? null);
